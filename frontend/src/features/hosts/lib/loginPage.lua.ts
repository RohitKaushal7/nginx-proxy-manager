/**
 * Runs inside nginx, on hosts that ask for a login with a page instead of the popup of the browser.
 *
 * It never decides who gets in. All it does is hand a login to NPM's own access list, which checks it on every
 * request. Whatever goes wrong in here, the visitor simply has no login and is refused.
 *
 * The form compares the login with the password file of the list. A right one becomes a "session" in a cookie.
 * Only a session can vouch for the visitor on other hosts, where it becomes a "guest". A guest can't vouch, so
 * an app on one host can't use its visitors to get into the others. A wrong one is kept as "refused", which
 * looks the same from outside: visitors the address rules turn away can't find out which passwords are right.
 *
 * All of these are sealed with a key made from the password file. That file never leaves the server, and
 * changes whenever the list is saved, which ends every session.
 */
export const LUA = String.raw`
local M = { ends = 0, size = 0, count = {}, good = {}, waiting = {} }
local DAYS, TICKET = 30 * 24 * 60 * 60, 30
-- For each process of nginx: tries in five minutes for a name from one address, for one address, for a name,
-- and through one proxy. Then how many things to remember.
local WINDOW, NAME, ADDRESS, MANY, PROXY, ROOM = 300, 20, 40, 60, 2000, 100000

-- The password file, unless NPM starts to write passwords in a way this page can't check
local function passwords(list)
  local file = io.open("/data/access/" .. list, "rb")
  local text = file and file:read("*a")
  if file then file:close() end
  if not text or text == "" then return nil end
  for line in text:gmatch("[^\n]+") do
    if not line:find("^[^:]*:%$apr1%$[^$]+%$") then return nil end
  end
  return text
end

local function cipher(list, iv)
  local text = passwords(list)
  if not text then return nil end
  local sha = require("resty.sha256"):new()
  sha:update("npm login page 3\n" .. text)
  local aes = require("resty.aes")
  return aes:new(sha:final(), nil, aes.cipher(256, "gcm"), { iv = iv })
end

-- Only good for one purpose, on one host, until a moment
local function seal(list, kind, host, expires, text)
  local iv = require("resty.random").bytes(12, true)
  local c = iv and cipher(list, iv)
  local out = c and c:encrypt(table.concat({ kind, host, expires, text }, "\n"))
  return out and ngx.encode_base64(iv .. out[2] .. out[1], true)
end

local function open(list, host, sealed)
  local raw = #sealed < 4096 and ngx.decode_base64(sealed)
  if not raw or #raw < 30 then return nil end
  local c = cipher(list, raw:sub(1, 12))
  local text = c and c:decrypt(raw:sub(29), raw:sub(13, 28))
  if not text then return nil end
  local kind, at, expires, rest = text:match("^(%a+)\n([^\n]*)\n(%d+)\n(.*)$")
  if at ~= host or tonumber(expires) <= ngx.time() then return nil end
  return { kind = kind, expires = tonumber(expires), text = rest }
end

local LETTERS = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

-- The way NPM stores passwords (Apache's variant of MD5 crypt)
local function apr1(password, salt)
  local md5, size = ngx.md5_bin, #password
  local parts, inner = { password, "$apr1$", salt }, md5(password .. salt .. password)
  for left = size, 1, -16 do parts[#parts + 1] = inner:sub(1, math.min(left, 16)) end
  while size > 0 do
    parts[#parts + 1] = size % 2 == 1 and "\0" or password:sub(1, 1)
    size = math.floor(size / 2)
  end
  local sum = md5(table.concat(parts))
  for i = 0, 999 do
    local odd = i % 2 == 1
    sum = md5((odd and password or sum) .. (i % 3 ~= 0 and salt or "") .. (i % 7 ~= 0 and password or "") ..
      (odd and sum or password))
  end
  local out = {}
  local function add(value, letters)
    for _ = 1, letters do
      out[#out + 1] = LETTERS:sub(value % 64 + 1, value % 64 + 1)
      value = math.floor(value / 64)
    end
  end
  for i = 1, 5 do
    add(sum:byte(i) * 65536 + sum:byte(i + 6) * 256 + sum:byte(i == 5 and 6 or i + 12), 4)
  end
  add(sum:byte(12), 2)
  return table.concat(out)
end

local function is_right(list, name, password)
  -- An unknown name takes as long as a known one
  local salt, hash = "nobody..", nil
  for line in (passwords(list) or ""):gmatch("[^\n]+") do
    local known, its_salt, its_hash = line:match("^([^:]*):%$apr1%$([^$]+)%$(%S+)")
    if known == name then
      salt, hash = its_salt:sub(1, 8), its_hash
      break
    end
  end
  return apr1(password, salt) == hash
end

local ffi = require("ffi")
pcall(ffi.cdef, "int inet_pton(int af, const char *src, void *dst);")

local function to_bytes(text)
  local v6 = text:find(":", 1, true)
  local buffer = ffi.new("unsigned char[16]")
  return ffi.C.inet_pton(v6 and 10 or 2, text, buffer) == 1 and ffi.string(buffer, v6 and 16 or 4)
end

-- Private networks, and the ranges of Cloudflare and CloudFront that NPM keeps up to date
local proxies = {}
local function add_proxy(text)
  local address, size = text:match("^([%x.:]+)/(%d+)$")
  local base = address and to_bytes(address)
  if base then proxies[#proxies + 1] = { base = base, size = tonumber(size) } end
end
for range in ("10.0.0.0/8 127.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 fc00::/7 fe80::/10 ::1/128"):gmatch("%S+") do
  add_proxy(range)
end
local ranges = io.open("/etc/nginx/conf.d/include/ip_ranges.conf", "r")
for line in (ranges and ranges:read("*a") or ""):gmatch("[^\n]+") do add_proxy(line:match("^set_real_ip_from%s+([^;%s]+)") or "") end
if ranges then ranges:close() end

local function is_proxy(address)
  for _, range in ipairs(proxies) do
    local whole = math.floor(range.size / 8)
    if #range.base == #address and range.base:sub(1, whole) == address:sub(1, whole) then
      local rest = 2 ^ (8 - range.size % 8)
      if rest == 256 or math.floor(range.base:byte(whole + 1) / rest) == math.floor(address:byte(whole + 1) / rest) then
        return true
      end
    end
  end
  return false
end

-- Behind a proxy everyone has its address. The last one it lists is the one it saw itself. The ones before
-- that can be made up by the visitor.
local function visitor()
  local address = ngx.var.binary_remote_addr
  local proxy, seen = is_proxy(address) and ngx.md5(address), nil
  if proxy then
    local list = ngx.var.http_x_forwarded_for
    seen = list and to_bytes(list:sub(-60):match("([%x.:]+)%s*$") or "")
  end
  address = seen or address
  -- Someone with IPv6 has a whole network of addresses
  return ngx.md5(#address == 16 and address:sub(1, 8) or address), seen and proxy
end

local function count(key, add)
  if ngx.time() > M.ends then M.ends, M.size, M.count, M.good = ngx.time() + WINDOW, 0, {}, {} end
  local known = M.count[key]
  if add == 0 or (not known and M.size >= ROOM) then return known or 0 end
  if not known then M.size = M.size + 1 end
  M.count[key] = (known or 0) + add
  return M.count[key]
end

-- Someone who reaches nginx past the proxy can still make up addresses. After many tries it counts as one visitor.
local function counted()
  local who, proxy = visitor()
  return proxy and count("p" .. proxy, 0) >= PROXY and proxy or who, proxy
end

local function pair(who, name) return ngx.md5(who .. ngx.md5(name)) end
local function login_key(who, name, password) return ngx.md5(who .. ngx.md5(name) .. ngx.md5(password)) end

local function is_blocked(name)
  local who = counted()
  return count("a" .. who, 0) >= ADDRESS or count(pair(who, name), 0) >= NAME
end

local function was_tried(name)
  local who, proxy = counted()
  count("a" .. who, 1)
  count(pair(who, name), 1)
  count("n" .. ngx.md5(name), 1)
  if proxy then count("p" .. proxy, 1) end
end

-- An app that keeps sending the same old password counts once
local function was_wrong(name, password)
  if count(login_key(counted(), name, password), 1) == 1 then was_tried(name) end
end

-- Slows down guessing from many addresses. Returns false when too many are waiting already.
local function wait(name)
  local key, who = "n" .. ngx.md5(name), counted()
  if count(key, 0) < MANY then
    if M.size < ROOM then return true end
    -- Guesses from thousands of addresses. There is no room left to tell them apart.
    key = "all"
  end
  local mine = key .. who
  if (M.waiting[key] or 0) >= 10 or M.waiting[mine] then return false end
  M.waiting[key], M.waiting[mine] = (M.waiting[key] or 0) + 1, 1
  ngx.sleep(3)
  M.waiting[key], M.waiting[mine] = M.waiting[key] > 1 and M.waiting[key] - 1 or nil, nil
  return true
end

local function split(login) return login:match("^([^:]*):?(.*)$") end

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

-- Tells other hosts with this list where the visitor signed in, so they can ask there. It is sealed, so nobody
-- can send visitors anywhere else.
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
  -- nginx can start over inside of a request that already has its login
  if (ngx.var.npm_login or "") ~= "" then return end
  ngx.var.npm_login = "none"
  local mine, plain, hints, others = {}, {}, {}, {}
  for part in (ngx.var.http_cookie or ""):gmatch("[^;]+") do
    local name, value = part:match("^%s*([^=%s]+)=(.*)$")
    if name == "__Host-npm_login_" .. list then
      mine[#mine + 1] = value
    elseif name == "npm_login_" .. list then
      plain[#plain + 1] = value
    elseif name == "npm_at_" .. list then
      hints[#hints + 1] = value
    elseif not (name and (name:find("npm_login_%d+$") or name:find("^npm_at_%d+$"))) then
      others[#others + 1] = part:gsub("^%s+", "")
    end
  end
  -- The app has no business with it
  if #others > 0 then ngx.req.set_header("Cookie", table.concat(others, "; ")) else ngx.req.clear_header("Cookie") end

  local typed = basic()
  if typed then
    ngx.var.npm_login = "basic"
    local name, password = split(typed)
    -- A login that worked a moment ago isn't a guess
    if M.good[login_key(visitor(), name, password)] then return end
    return (is_blocked(name) or not wait(name)) and stop_tries()
  end
  if #mine == 0 and not is_https() then mine = plain end
  for i = 1, math.min(#mine, 4) do
    local found = open(list, ngx.var.host, mine[i])
    if found and (found.kind == "session" or found.kind == "guest" or found.kind == "refused") then
      if found.kind ~= "refused" then
        ngx.req.set_header("Authorization", "Basic " .. ngx.encode_base64(found.text))
      end
      ngx.ctx.npm_login = found
      ngx.var.npm_login = found.kind
      return
    end
  end
  ngx.var.npm_hints = table.concat(hints, " ", 1, math.min(#hints, 4))
end

-- Every answer of the host
function M.answer(list)
  local h, typed = ngx.header, ngx.var.npm_login == "basic" and ngx.var.upstream_addr and basic()
  if typed then
    -- With some lists the address alone is enough, so getting here says nothing about the login
    local name, password = split(typed)
    local key = login_key(visitor(), name, password)
    if not M.good[key] then
      if is_right(list, name, password) then M.good[key] = true else was_wrong(name, password) end
    end
  end
  -- What is behind a login may only be kept by the browser that asked for it
  local rule = h["Cache-Control"]
  if type(rule) == "table" then rule = table.concat(rule, ", ") end
  local kept, own = {}, false
  -- Quoted lists only speak about single headers
  for part in (rule or ""):lower():gsub('=%b""', "=headers"):gmatch("[^,%s]+") do
    if part == "private" or part == "no-store" then own = true end
    if part ~= "public" and not part:find("^s%-maxage") and part ~= "proxy-revalidate" and not part:find("=headers$") then
      kept[#kept + 1] = part
    end
  end
  if not own then
    table.insert(kept, 1, "private")
    h["Cache-Control"] = table.concat(kept, ", ")
  end
  for _, name in ipairs({ "CDN-Cache-Control", "Cloudflare-CDN-Cache-Control", "Surrogate-Control" }) do h[name] = nil end
end

-- The access list said no
function M.refused(list, html)
  local state = ngx.var.npm_login
  -- This 401 came from the app itself
  if ngx.var.upstream_status then
    ngx.ctx.no_popup = true
    return say(401, "The app refused this request\n")
  end
  if state == "basic" then was_wrong(split(basic() or "")) end
  local agent = ngx.var.http_user_agent or ""
  local browser = ngx.var.http_sec_fetch_mode or (ngx.var.http_accept or ""):find("text/html", 1, true) or
    (agent:find("^Mozilla/5") and not agent:find("ffice"))
  -- Apps wait for the usual question before they send their login. So does everyone if the page can't work.
  if not browser or not passwords(list) then return say(401, "Sign in first\n") end
  ngx.ctx.no_popup = true

  local host, near, seen = ngx.var.host, {}, {}
  if state == "none" then
    for sealed in (ngx.var.npm_hints or ""):gmatch("%S+") do
      local hint = open(list, site(host) or "", sealed)
      local at = hint and hint.kind == "hint" and hint.text
      if at and at ~= host and not seen[at] and at:find("^[%w._-]+$") then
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
    HIDDEN = (state == "refused" or state == "basic") and "" or "hidden",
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

-- The form
function M.sign_in(list)
  local from, text = origin()
  if ngx.req.get_method() ~= "POST" or (from and from ~= ngx.var.host) then return ngx.redirect("/", 303) end
  ngx.req.read_body()
  local form = ngx.req.get_post_args(10) or {}
  local name, password, to = form.username, form.password, form.next
  if type(to) ~= "string" or not to:find("^/") or to:find("^/[/\\]") or to:find("%c") then to = "/" end
  if type(name) == "string" and type(password) == "string" and #name < 256 and #password < 512 and not name:find("[:%c]") then
    if is_blocked(name) or not wait(name) then return stop_tries() end
    local right = is_right(list, name, password)
    -- Both answers look and count the same. The next page tells, if the address rules let the visitor see it.
    was_tried(name)
    local host, expires = ngx.var.host, ngx.time() + DAYS
    local value = seal(list, right and "session" or "refused", host, expires, name .. ":" .. password)
    local hint = value and site(host) and seal(list, "hint", site(host), ngx.time() + DAYS, host)
    if value then
      local secure = is_https() or (text or ""):lower():sub(1, 8) == "https://"
      local cookies = { login_cookie(list, value, DAYS, secure) }
      if hint then add_hints(cookies, list, hint, DAYS, secure) end
      ngx.header["Set-Cookie"] = cookies
    end
  end
  ngx.redirect(to, 303)
end

-- Someone who signed in here opens another host with the same list
function M.vouch(list)
  local host, from = origin()
  local known = ngx.ctx.npm_login
  if not known or known.kind == "guest" or not host or host == ngx.var.host or not site(host) or
    site(host) ~= site(ngx.var.host) then
    return say(403, "No\n")
  end
  ngx.header["Access-Control-Allow-Origin"] = from
  ngx.header["Access-Control-Allow-Credentials"] = "true"
  ngx.header["Vary"] = "Origin"
  local about = visitor() .. "\n" .. known.expires .. "\n" .. known.text
  say(200, seal(list, "ticket", host, ngx.time() + TICKET, about) or "")
end

-- That other host takes the word for it, but only from the same visitor
function M.enter(list)
  if ngx.req.get_method() ~= "POST" or origin() ~= ngx.var.host then return say(403, "No\n") end
  ngx.req.read_body()
  local ticket = open(list, ngx.var.host, ngx.req.get_body_data() or "")
  local who, expires, login = ((ticket and ticket.kind == "ticket") and ticket.text or ""):match("^(%x+)\n(%d+)\n(.*)$")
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
