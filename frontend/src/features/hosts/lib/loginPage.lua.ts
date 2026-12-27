/**
 * Runs inside nginx, on hosts that ask for a login with a page instead of the popup of the browser.
 *
 * It never decides who gets in. All it does is hand a login to NPM's own access list, which checks it on every
 * request. Whatever goes wrong in here, the visitor simply has no login and is refused.
 *
 * A login that was typed in starts as a "try". Once the access list has accepted it, it becomes a "session".
 * Only a session can vouch for the visitor on other hosts, where it becomes a "guest". A guest can't vouch, so
 * an app on one host can't use its visitors to get into the others.
 *
 * All of these are sealed with a key made from the password file of the list. That file never leaves the
 * server, and changes whenever the list is saved, which ends every session.
 */
export const LUA = String.raw`
local M = { ends = 0, size = 0, count = {} }
local DAYS, TRY, TICKET = 30 * 24 * 60 * 60, 300, 30
local WINDOW, MAX_TRIES, MANY = 300, 10, 50

local function key(list)
  local file = io.open("/data/access/" .. list, "rb")
  local text = file and file:read("*a")
  if file then file:close() end
  if not text or text == "" then return nil end
  local sha = require("resty.sha256"):new()
  sha:update("npm login page 2\n" .. text)
  return sha:final()
end

local function cipher(list, iv)
  local k = key(list)
  local aes = require("resty.aes")
  return k and aes:new(k, nil, aes.cipher(256, "gcm"), { iv = iv })
end

-- Only good for one purpose, on one host, until a moment
local function seal(list, kind, host, expires, login)
  local iv = require("resty.random").bytes(12, true)
  local c = iv and cipher(list, iv)
  local out = c and c:encrypt(table.concat({ kind, host, expires, login }, "\n"))
  return out and ngx.encode_base64(iv .. out[2] .. out[1], true)
end

local function open(list, host, sealed)
  local raw = #sealed < 4096 and ngx.decode_base64(sealed)
  if not raw or #raw < 30 then return nil end
  local c = cipher(list, raw:sub(1, 12))
  local text = c and c:decrypt(raw:sub(29), raw:sub(13, 28))
  if not text then return nil end
  local kind, at, expires, login = text:match("^(%a+)\n([^\n]*)\n(%d+)\n(.*)$")
  if at ~= host or tonumber(expires) <= ngx.time() then return nil end
  return { kind = kind, expires = tonumber(expires), login = login }
end

local function visitor()
  local address = ngx.var.binary_remote_addr
  -- Someone with IPv6 has a whole network of addresses
  return ngx.md5(#address == 16 and address:sub(1, 8) or address)
end

-- Counts refused logins, for a name from one address and for the name alone
local function refusals(name, add)
  if ngx.time() > M.ends or M.size > 5000 then M.ends, M.size, M.count = ngx.time() + WINDOW, 0, {} end
  local found = {}
  for i, k in ipairs({ ngx.md5(visitor() .. name), ngx.md5(name) }) do
    if add > 0 and not M.count[k] then M.size = M.size + 1 end
    found[i] = (M.count[k] or 0) + add
    if add > 0 then M.count[k] = found[i] end
  end
  return found[1], found[2]
end

local function too_many(login) return (refusals(login:match("^[^:]*"), 0)) >= MAX_TRIES end

local function basic()
  local sealed = (ngx.var.http_authorization or ""):match("^[Bb][Aa][Ss][Ii][Cc] +(%S+)")
  return sealed and (ngx.decode_base64(sealed) or "")
end

local function origin()
  local text = ngx.var.http_origin
  if not text then return nil end
  local short = #text < 300 and text:lower() or ""
  return short:match("^https?://([%w._-]+)$") or short:match("^https?://([%w._-]+):%d+$") or "", text
end

-- "example.com" for "photos.example.com"
local function site(host)
  local parts = {}
  for part in host:sub(1, 255):gmatch("[^.]+") do parts[#parts + 1] = part end
  return #parts > 1 and parts[#parts - 1] .. "." .. parts[#parts]
end

local function is_https()
  return ngx.var.scheme == "https" or (ngx.var.http_x_forwarded_proto or ""):lower() == "https"
end

local function cookie(name, value, age, secure, domain)
  return name .. "=" .. value .. "; Path=/; Max-Age=" .. age .. "; HttpOnly; SameSite=Lax" ..
    (secure and "; Secure" or "") .. (domain and "; Domain=" .. domain or "")
end

-- Over HTTPS the browser makes sure that no other host can set a cookie with this name
local function login_cookie(list, value, age, secure)
  return cookie((secure and "__Host-" or "") .. "npm_login_" .. list, value, age, secure)
end

-- Tells other hosts with this list where the visitor signed in, so they can ask there. It is no secret.
local function add_hints(cookies, list, at, age, secure)
  local parent = ngx.var.host:match("^[^.]+%.(.+)$")
  while parent and parent:find(".", 1, true) and #cookies < 6 do
    cookies[#cookies + 1] = cookie("npm_at_" .. list, at, age, secure, parent)
    parent = parent:match("^[^.]+%.(.+)$")
  end
end

local function say(status, text)
  ngx.status = status
  ngx.header.content_type = "text/plain; charset=utf-8"
  ngx.header["Cache-Control"] = "no-store"
  ngx.print(text)
end

local function stop_tries()
  say(429, "Too many wrong logins. Wait five minutes, then try again.\n")
  ngx.exit(ngx.HTTP_OK)
end

-- Before anything else: takes the sealed login out of the cookies and gives it to the access list
function M.check(list)
  if ngx.var.npm_login ~= "" then return end
  ngx.var.npm_login = "none"
  local mine, plain, others, all = {}, {}, {}, ngx.var.http_cookie
  for part in (all or ""):gmatch("[^;]+") do
    local name, value = part:match("^%s*([^=%s]+)=(.*)$")
    if name == "__Host-npm_login_" .. list then
      mine[#mine + 1] = value
    elseif name == "npm_login_" .. list then
      plain[#plain + 1] = value
    elseif not (name and name:find("npm_login_%d+$")) then
      others[#others + 1] = part:gsub("^%s+", "")
    end
  end
  -- The app has no business with it
  if #others > 0 then ngx.req.set_header("Cookie", table.concat(others, "; ")) else ngx.req.clear_header("Cookie") end

  local typed = basic()
  if typed then
    ngx.var.npm_login = "basic"
    return too_many(typed) and stop_tries()
  end
  local secure = #mine > 0
  if not secure and not is_https() then mine = plain end
  for i = 1, math.min(#mine, 4) do
    local found = open(list, ngx.var.host, mine[i])
    if found and found.kind ~= "ticket" then
      if found.kind == "try" and too_many(found.login) then return stop_tries() end
      found.secure = secure
      ngx.req.set_header("Authorization", "Basic " .. ngx.encode_base64(found.login))
      ngx.ctx.npm_login = found
      ngx.var.npm_login = found.kind
      return
    end
  end
end

-- Every answer, after the access list let the visitor in
function M.answer(list)
  local h, known = ngx.header, ngx.ctx.npm_login
  -- What is behind a login may only be kept by the browser that asked for it
  local rule = h["Cache-Control"]
  if type(rule) == "table" then rule = table.concat(rule, ", ") end
  local low = (rule or ""):lower()
  if not low:find("no-store", 1, true) and not low:find("private", 1, true) then
    local rest = low:gsub("public", ""):gsub("s%-maxage=%d+", ""):gsub("proxy%-revalidate", "")
    local kept = { "private" }
    for part in rest:gmatch("[^,]+") do
      if part:find("%S") then kept[#kept + 1] = part:gsub("^%s+", "") end
    end
    h["Cache-Control"] = table.concat(kept, ", ")
  end
  for _, name in ipairs({ "CDN-Cache-Control", "Cloudflare-CDN-Cache-Control", "Surrogate-Control" }) do h[name] = nil end

  if known and known.kind == "try" and (ngx.var.upstream_addr or ngx.status < 400) then
    local host = ngx.var.host
    local value = seal(list, "session", host, ngx.time() + DAYS, known.login)
    if value then
      local cookies = { login_cookie(list, value, DAYS, known.secure) }
      add_hints(cookies, list, host, DAYS, known.secure)
      local before = h["Set-Cookie"]
      for _, other in ipairs(type(before) == "table" and before or { before }) do cookies[#cookies + 1] = other end
      h["Set-Cookie"] = cookies
    end
  end
end

-- The access list said no
function M.refused(list, html)
  local state = ngx.var.npm_login
  -- This 401 came from the app itself
  if ngx.var.upstream_status then
    ngx.ctx.no_popup = true
    return say(401, "The app refused this request\n")
  end
  if state == "basic" or state == "try" then
    local _, total = refusals((basic() or ""):match("^[^:]*"), 1)
    -- Slows down guessing from many addresses, without locking anyone out
    if total > MANY then ngx.sleep(2) end
  end
  local agent = ngx.var.http_user_agent or ""
  local browser = ngx.var.http_sec_fetch_mode or (ngx.var.http_accept or ""):find("text/html", 1, true) or
    (agent:find("^Mozilla/5") and not agent:find("ffice"))
  -- Apps wait for the usual question before they send their login. So does everyone if the page can't work.
  if not browser or not key(list) then return say(401, "Sign in first\n") end
  ngx.ctx.no_popup = true

  local host, near, seen = ngx.var.host, {}, {}
  if state == "none" then
    for at in (ngx.var.http_cookie or ""):gmatch("npm_at_" .. list .. "=([%w._-]+)") do
      if at ~= host and not seen[at] and site(at) and site(at) == site(host) and #near < 4 then
        seen[at] = true
        near[#near + 1] = at
      end
    end
  elseif state ~= "basic" then
    ngx.header["Set-Cookie"] = { login_cookie(list, "", 0, true), login_cookie(list, "", 0, false) }
  end

  local to = ngx.var.request_uri
  if ngx.req.get_method() ~= "GET" or #to > 4000 or not to:find("^/") or to:find("^/[/\\]") then to = "/" end
  local nonce = ngx.encode_base64(require("resty.random").bytes(12, true) or tostring(math.random()), true)
  local escape = { ["&"] = "&amp;", ["<"] = "&lt;", [">"] = "&gt;", ['"'] = "&quot;", ["'"] = "&#39;" }
  local connect = { "'self'" }
  for _, at in ipairs(near) do connect[#connect + 1] = (is_https() and "https" or "http") .. "://" .. at .. ":*" end
  local fill = {
    HOST = host, NEXT = to, NEAR = table.concat(near, " "), NONCE = nonce,
    HIDDEN = (state == "try" or state == "basic") and "" or "hidden",
  }
  ngx.header.content_type = "text/html; charset=utf-8"
  ngx.header["Cache-Control"] = "no-store"
  ngx.header["X-Content-Type-Options"] = "nosniff"
  ngx.header["Referrer-Policy"] = "same-origin"
  ngx.header["Content-Security-Policy"] = "default-src 'none'; base-uri 'none'; form-action 'self'; style-src 'nonce-" ..
    nonce .. "'; script-src 'nonce-" .. nonce .. "'; connect-src " .. table.concat(connect, " ")
  ngx.print((ngx.decode_base64(html):gsub("{{(%u+)}}", function(name)
    return ((fill[name] or ""):gsub("[&<>\"']", escape))
  end)))
end

function M.header()
  if ngx.ctx.no_popup then ngx.header["WWW-Authenticate"] = nil end
end

-- The form. Whether the login is right only shows on the next page, where the access list looks at it.
function M.sign_in(list)
  local from, text = origin()
  if ngx.req.get_method() ~= "POST" or (from and from ~= ngx.var.host) then return ngx.redirect("/", 303) end
  ngx.req.read_body()
  local form = ngx.req.get_post_args(10) or {}
  local name, password, to = form.username, form.password, form.next
  if type(to) ~= "string" or not to:find("^/") or to:find("^/[/\\]") or to:find("%c") then to = "/" end
  if type(name) == "string" and type(password) == "string" and #name + #password < 1500 and not name:find("[:%c]") then
    local login, secure = name .. ":" .. password, is_https() or (text or ""):lower():sub(1, 8) == "https://"
    if too_many(login) then return stop_tries() end
    local value = seal(list, "try", ngx.var.host, ngx.time() + TRY, login)
    if value then ngx.header["Set-Cookie"] = login_cookie(list, value, TRY, secure) end
  end
  ngx.redirect(to, 303)
end

-- Someone who signed in here opens another host with the same list
function M.vouch(list)
  local host, from = origin()
  local known = ngx.ctx.npm_login
  if not known or known.kind ~= "session" or not host or host == ngx.var.host or not site(host) or
    site(host) ~= site(ngx.var.host) then
    return say(403, "No\n")
  end
  ngx.header["Access-Control-Allow-Origin"] = from
  ngx.header["Access-Control-Allow-Credentials"] = "true"
  ngx.header["Vary"] = "Origin"
  local about = visitor() .. "\n" .. known.expires .. "\n" .. known.login
  say(200, seal(list, "ticket", host, ngx.time() + TICKET, about) or "")
end

-- That other host takes the word for it, but only from the same visitor
function M.enter(list)
  if ngx.req.get_method() ~= "POST" or origin() ~= ngx.var.host then return say(403, "No\n") end
  ngx.req.read_body()
  local ticket = open(list, ngx.var.host, ngx.req.get_body_data() or "")
  local who, expires, login = ((ticket and ticket.kind == "ticket") and ticket.login or ""):match("^(%x+)\n(%d+)\n(.*)$")
  local value = who and who == visitor() and tonumber(expires) > ngx.time() and
    seal(list, "guest", ngx.var.host, expires, login)
  if not value then return say(403, "No\n") end
  local secure = is_https() or (ngx.var.http_origin or ""):lower():sub(1, 8) == "https://"
  ngx.header["Set-Cookie"] = login_cookie(list, value, expires - ngx.time(), secure)
  ngx.header["Cache-Control"] = "no-store"
  ngx.status = 204
end

function M.sign_out(list)
  local cookies = { login_cookie(list, "", 0, true), login_cookie(list, "", 0, false) }
  add_hints(cookies, list, "", 0, is_https())
  ngx.header["Set-Cookie"] = cookies
  ngx.redirect("/", 303)
end

return M
`.trim();
