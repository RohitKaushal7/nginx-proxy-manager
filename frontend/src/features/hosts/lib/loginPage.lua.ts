/**
 * Runs inside nginx, on hosts that ask for a login with a page instead of the popup of the browser.
 *
 * It never decides who gets in. All it does is hand a login to NPM's own access list, which checks it on every
 * request. Whatever goes wrong in here, the visitor simply has no login and is refused.
 *
 * What is sealed can only be read with a key made from the password file of the list. That file never leaves
 * the server, and changes whenever the list is saved, which ends every session.
 */
export const LUA = String.raw`
local M = { tries = { ends = 0, count = {} } }
local DAYS = 30 * 24 * 60 * 60
local TICKET = 30
local MAX_TRIES, WINDOW = 20, 300

local function key(list)
  local file = io.open("/data/access/" .. list, "rb")
  local text = file and file:read("*a")
  if file then file:close() end
  if not text or text == "" then return nil end
  local sha = require("resty.sha256"):new()
  sha:update("npm login page\n" .. text)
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

local function open(list, kind, host, sealed)
  local raw = #sealed < 4096 and ngx.decode_base64(sealed)
  if not raw or #raw < 30 then return nil end
  local c = cipher(list, raw:sub(1, 12))
  local text = c and c:decrypt(raw:sub(29), raw:sub(13, 28))
  if not text then return nil end
  local k, h, expires, login = text:match("^(%a+)\n([^\n]*)\n(%d+)\n(.*)$")
  if k ~= kind or h ~= host or tonumber(expires) <= ngx.time() then return nil end
  return login, tonumber(expires)
end

local function visitor()
  local address = ngx.var.binary_remote_addr
  -- Someone with IPv6 has a whole network of addresses
  return #address == 16 and address:sub(1, 8) or address
end

local function tried(add)
  local t = M.tries
  if ngx.time() > t.ends then t.ends, t.count = ngx.time() + WINDOW, {} end
  local who = visitor()
  t.count[who] = (t.count[who] or 0) + add
  return t.count[who] > MAX_TRIES
end

local function origin()
  local text = ngx.var.http_origin
  if not text then return nil end
  local host = text:lower():match("^https?://([%w.-]+)$") or text:lower():match("^https?://([%w.-]+):%d+$")
  return host or "", text
end

-- "example.com" for "photos.example.com"
local function site(host) return host:match("([^.]+%.[^.]+)$") end

local function is_https()
  local _, from = origin()
  return ngx.var.scheme == "https" or (from or ""):lower():sub(1, 8) == "https://"
end

local function cookie(name, value, age, rest)
  return name .. "=" .. value .. "; Path=/; Max-Age=" .. age .. "; HttpOnly; SameSite=Lax" ..
    (is_https() and "; Secure" or "") .. (rest or "")
end

-- Other hosts with this list see where the visitor signed in last, and can ask there. It says nothing else.
local function set_cookies(list, value, at, age)
  local cookies = { cookie("npm_login_" .. list, value, age) }
  local parent = ngx.var.host:match("^[^.]+%.(.+)$")
  while parent and parent:find(".", 1, true) and #cookies < 5 do
    cookies[#cookies + 1] = cookie("npm_at_" .. list, at, age, "; Domain=" .. parent)
    parent = parent:match("^[^.]+%.(.+)$")
  end
  ngx.header["Set-Cookie"] = cookies
end

local function start(list, login, expires)
  local host = ngx.var.host
  local value = seal(list, "session", host, expires, login)
  if value then set_cookies(list, value, host, expires - ngx.time()) end
  return value
end

local function say(status, text)
  ngx.status = status
  ngx.header.content_type = "text/plain; charset=utf-8"
  ngx.header["Cache-Control"] = "no-store"
  ngx.print(text)
end

-- Before anything else: takes the sealed login out of the cookies and gives it to the access list
function M.check(list)
  if ngx.var.npm_login ~= "" then return end
  ngx.var.npm_login = "none"
  local mine, others, all = {}, {}, ngx.var.http_cookie
  for part in (all or ""):gmatch("[^;]+") do
    local name, value = part:match("^%s*([^=%s]+)=(.-)%s*$")
    if name == "npm_login_" .. list then
      mine[#mine + 1] = value
    elseif not (name and name:find("^npm_login_%d+$")) then
      others[#others + 1] = part:match("^%s*(.-)%s*$")
    end
  end
  -- The app has no business with it
  if #others > 0 then ngx.req.set_header("Cookie", table.concat(others, "; ")) else ngx.req.clear_header("Cookie") end

  if (ngx.var.http_authorization or ""):lower():find("^basic ") then
    ngx.var.npm_login = "basic"
    if tried(0) then return ngx.exit(429) end
    return
  end
  for _, value in ipairs(mine) do
    local login, expires = open(list, "session", ngx.var.host, value)
    if login then
      ngx.req.set_header("Authorization", "Basic " .. ngx.encode_base64(login))
      ngx.ctx.npm_login = { login = login, expires = expires }
      ngx.var.npm_login = "cookie"
      return
    end
  end
end

-- The access list said no
function M.refused(list, html)
  local state = ngx.var.npm_login
  if state == "basic" then tried(1) end
  local browser = ngx.var.http_sec_fetch_mode or (ngx.var.http_accept or ""):find("text/html", 1, true) or
    (ngx.var.http_user_agent or ""):find("^Mozilla/")
  -- Apps wait for the usual question before they send their login. So does everyone if the page can't work.
  if not browser or not key(list) then return say(401, "Sign in first\n") end
  ngx.ctx.no_popup = true

  local host, near, seen = ngx.var.host, {}, {}
  if state == "none" then
    for at in (ngx.var.http_cookie or ""):gmatch("npm_at_" .. list .. "=([%w.-]+)") do
      if at ~= host and not seen[at] and site(at) and site(at) == site(host) and #near < 4 then
        seen[at] = true
        near[#near + 1] = at
      end
    end
  elseif state == "cookie" then
    ngx.header["Set-Cookie"] = cookie("npm_login_" .. list, "", 0)
  end

  local to = ngx.var.request_uri
  if ngx.req.get_method() ~= "GET" or not to:find("^/") or to:find("^/[/\\]") then to = "/" end
  local nonce = ngx.encode_base64(require("resty.random").bytes(12, true) or tostring(math.random()), true)
  local escape = { ["&"] = "&amp;", ["<"] = "&lt;", [">"] = "&gt;", ['"'] = "&quot;", ["'"] = "&#39;" }
  local connect = { "'self'" }
  for _, at in ipairs(near) do connect[#connect + 1] = ngx.var.scheme .. "://" .. at .. ":*" end
  local fill = {
    HOST = host, NEXT = to, NEAR = table.concat(near, " "), NONCE = nonce,
    HIDDEN = (state == "cookie" or state == "basic") and "" or "hidden",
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

-- The form. A wrong login is sealed too: the access list refuses it on the next page.
function M.sign_in(list)
  local from = origin()
  if ngx.req.get_method() ~= "POST" or (from and from ~= ngx.var.host) then return ngx.redirect("/", 303) end
  if tried(1) then return say(429, "Too many tries. Wait five minutes, then try again.\n") end
  ngx.req.read_body()
  local form = ngx.req.get_post_args(10) or {}
  local name, password, to = form.username, form.password, form.next
  if type(to) ~= "string" or not to:find("^/") or to:find("^/[/\\]") or to:find("%c") then to = "/" end
  if type(name) == "string" and type(password) == "string" and not name:find("[:%c]") then
    start(list, name .. ":" .. password, ngx.time() + DAYS)
  end
  ngx.redirect(to, 303)
end

-- Someone who is signed in here opens another host with the same list. The access list has checked the login.
function M.vouch(list)
  local host, from = origin()
  local known = ngx.ctx.npm_login
  if not known or not host or host == ngx.var.host or not site(host) or site(host) ~= site(ngx.var.host) then
    return say(403, "No\n")
  end
  ngx.header["Access-Control-Allow-Origin"] = from
  ngx.header["Access-Control-Allow-Credentials"] = "true"
  ngx.header["Vary"] = "Origin"
  say(200, seal(list, "ticket", host, ngx.time() + TICKET, known.expires .. "\n" .. known.login) or "")
end

-- That other host takes the word for it
function M.enter(list)
  if ngx.req.get_method() ~= "POST" or origin() ~= ngx.var.host then return say(403, "No\n") end
  ngx.req.read_body()
  local ticket = open(list, "ticket", ngx.var.host, ngx.req.get_body_data() or "")
  local expires, login = (ticket or ""):match("^(%d+)\n(.*)$")
  if not expires or tonumber(expires) <= ngx.time() or not start(list, login, tonumber(expires)) then
    return say(403, "No\n")
  end
  ngx.status = 204
end

function M.sign_out(list)
  set_cookies(list, "", "", 0)
  ngx.redirect("/", 303)
end

return M
`.trim();
