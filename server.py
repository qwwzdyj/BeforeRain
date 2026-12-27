#!/usr/bin/env python3
"""BeforeRain 演示服务，Python 3.9+，仅使用标准库。

python3 server.py
配置项从环境变量或同目录 .env 文件读取，环境变量优先。
QIANYU_API_KEY: 高德千舆地理编码与驾车路线（https://lbsai.amap.com/open-api）。
AMAP_WEB_KEY: 可选，高德 Web 服务路径规划 2.0，支持 avoidpolygons。
AMAP_JS_KEY / AMAP_JS_SECURITY_CODE: 可选，仅限设置了域名白名单的浏览器端配置。
HOST / PORT: 默认 127.0.0.1:8080。
"""
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit, unquote
from urllib.request import Request, urlopen
import json
import math
import mimetypes
import os
import re
import threading
import time

DIR = Path(__file__).resolve().parent
WEB = (DIR / "web").resolve()
if (DIR / ".env").is_file():
    for line in (DIR / ".env").read_text("utf-8-sig").splitlines():
        name, _, value = line.partition("=")
        name = name.strip()
        if name in {"QIANYU_API_KEY", "AMAP_WEB_KEY", "AMAP_JS_KEY",
                    "AMAP_JS_SECURITY_CODE", "PORT", "HOST"}:
            os.environ.setdefault(name, value.strip().strip("\"'"))

QIANYU = os.environ.get("QIANYU_API_KEY", "").strip()
WEBKEY = os.environ.get("AMAP_WEB_KEY", "").strip()
ORIGIN = "118.1425,24.5098"
LOTS = {"A": "118.1233,24.5224", "B": "118.1672,24.5247", "C": "118.1627,24.4937"}

class InputError(ValueError):
    pass

class BusyError(Exception):
    pass

# 整个实例最多每分钟24次上游请求；相同请求合并，短时复用，避免开场并发消耗配额。
_recent = deque()
_cache = {}
_guard = threading.Lock()

def cached(key, lifetime, fn):
    with _guard:
        now = time.monotonic()
        if key in _cache and _cache[key][0] > now:
            return _cache[key][1]
        while _recent and _recent[0] <= now - 60:
            _recent.popleft()
        if len(_recent) >= 24:
            raise BusyError
        _recent.append(now)
        data = fn()
        for k in list(_cache):
            if _cache[k][0] <= now:
                del _cache[k]
        _cache[key] = (time.monotonic() + lifetime, data)
        return data

def upstream(req):
    with urlopen(req, timeout=3) as response:
        return json.loads(response.read(2500000))

def qianyu(method, params):
    req = Request("https://aicloud.amap.com/rest/api/qianyu/lbs/" + method,
                  data=json.dumps({"request": params}).encode(),
                  headers={"key": QIANYU, "Content-Type": "application/json"})
    result = upstream(req)
    if str(result.get("code")) != "0":
        raise RuntimeError("高德千舆未返回成功状态")
    return result["data"]

def geocode(address):
    if not QIANYU:
        raise InputError("请先在服务端配置 QIANYU_API_KEY。")
    if not isinstance(address, str) or not re.fullmatch(r"[\u3400-\u9fffA-Za-z0-9（）、()\s·\-号]{2,60}", address.strip()):
        raise InputError("请输入 2 到 60 个字符的厦门市内地址。")
    address = re.sub(r"^(福建省?)?(厦门市?)?", "", address.strip())
    if not address:
        raise InputError("请输入厦门市内的具体地点。")
    address = "福建省厦门市" + address
    data = cached(("geo", address), 180, lambda: qianyu("geo", {"address": address, "city": "厦门市"}))
    for match in data.get("geocodes", []) or []:
        if not str(match.get("adcode", "")).startswith("3502"):
            continue
        point = match["coordinate"]
        return {"ok": True, "source": "高德千舆", "address": match["formattedAddress"],
                "coord": [float(point["longitude"]), float(point["latitude"])],
                "district": match.get("district", ""), "adcode": str(match["adcode"]),
                "level": match.get("level", "")}
    raise InputError("未找到厦门市内匹配地点，请补全区、街道或门牌号。")

def polygon_param(points):
    if not points:
        return ""
    if not isinstance(points, list) or not 3 <= len(points) <= 16:
        raise InputError("避让区域需包含 3 到 16 个顶点。")
    result = []
    for p in points:
        if not (isinstance(p, list) and len(p) == 2 and
                all(type(x) in (int, float) for x in p) and
                117.8 <= p[0] <= 118.5 and 24.3 <= p[1] <= 24.9):
            raise InputError("请在厦门演练范围内绘制风险区。")
        result.append("%.6f,%.6f" % tuple(p))
    return ";".join(result)

def driving(lot, avoid, via_web):
    destination = LOTS[lot]
    params = {"origin": ORIGIN, "destination": destination}
    if via_web:
        params.update(key=WEBKEY, show_fields="cost,polyline", strategy="0")
        if avoid:
            params["avoidpolygons"] = avoid
        data = upstream("https://restapi.amap.com/v5/direction/driving?" + urlencode(params))
    else:
        data = qianyu("direction", dict(params, mode="driving"))
    if str(data.get("status")) != "1":
        raise RuntimeError("路线服务未返回成功状态")
    route = data["route"]["paths"][0]
    seconds = int(route.get("duration") or route.get("cost", {}).get("duration"))
    meters = int(route["distance"])
    points = []
    for step in route["steps"]:
        for coord in (step.get("polyline") or "").split(";"):
            if not coord:
                continue
            lng, lat = map(float, coord.split(","))
            if not 117.5 < lng < 119 or not 24 < lat < 25:
                raise ValueError("超出演练范围")
            if not points or points[-1] != [lng, lat]:
                points.append([lng, lat])
    if len(points) < 2 or seconds <= 0 or meters <= 0:
        raise ValueError("路线信息不完整")
    return {"id": lot, "meters": meters, "seconds": seconds, "minutes": math.ceil(seconds/60),
            "km": round(meters/1000, 1), "path": points, "source": "高德Web服务" if via_web else "高德千舆"}

def routes(polygon):
    if not (WEBKEY or QIANYU):
        return {"routes": [], "notice": "未配置路线服务，使用演练路线与本地相交排查。"}
    # 千舆 direction 不接收自定义避让区域；有 Web 服务权限时才请求避让。
    via_web = bool(WEBKEY and (polygon or not QIANYU))
    avoid = polygon_param(polygon) if via_web else ""
    result = []
    for lot in LOTS:
        try:
            result.append(cached(("direction", lot, avoid, via_web), 180,
                                 lambda: driving(lot, avoid, via_web)))
        except BusyError:
            if not result:
                raise
            break
        except Exception:
            # 不外传第三方错误文本，其中可能带请求凭据。
            continue
    if not result:
        return {"routes": [], "notice": "高德算路未成功，沿用原路线并进行本地相交排查。"}
    notice = "已同步" + result[0]["source"] + " " + str(len(result)) + " 条驾车路线。"
    if len(result) < len(LOTS):
        notice += "其余线路沿用原数据。"
    if polygon:
        notice += "已请求避让并复查穿越线路。" if via_web else "按风险区排除相交路线，不自动绕行。"
    return {"routes": result, "notice": notice}

class Handler(BaseHTTPRequestHandler):
    server_version = "BeforeRain"
    sys_version = ""
    timeout = 15

    def reply(self, code, content, mime="application/json; charset=utf-8", head=False):
        if not isinstance(content, bytes):
            content = json.dumps(content, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Cache-Control", "no-store" if mime.startswith("application/json") else "no-cache")
        self.end_headers()
        if not head:
            self.wfile.write(content)

    def stream_demo(self, file, head):
        """Stream the public MP4; browsers seek to guide chapters via byte ranges."""
        total = file.stat().st_size
        start, end = 0, total - 1
        requested = self.headers.get("Range", "")
        if requested:
            m = re.fullmatch(r"bytes=(\d{0,16})-(\d{0,16})", requested.strip())
            if m and (m[1] or m[2]):
                if m[1]:
                    start = int(m[1])
                    end = min(end, int(m[2])) if m[2] else end
                else:
                    start = max(0, total - int(m[2]))
            else:
                start = total
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{total}")
                self.end_headers()
                return
        self.send_response(206 if requested else 200)
        if requested:
            self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Content-Length", str(end-start+1))
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()
        if head:
            return
        try:
            with file.open("rb") as stream:
                stream.seek(start)
                left = end-start+1
                while left > 0:
                    chunk = stream.read(min(65536, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Paused or skipped to a different chapter.

    def do_GET(self, head=False):
        path = unquote(urlsplit(self.path).path)
        if path == "/api/config":
            return self.reply(200, {"qianyu": bool(QIANYU), "web": bool(WEBKEY),
                                    "jsKey": os.environ.get("AMAP_JS_KEY", ""),
                                    "securityJsCode": os.environ.get("AMAP_JS_SECURITY_CODE", "")},
                              head=head)
        file = (WEB / (path.lstrip("/") or "index.html")).resolve()
        if WEB not in file.parents or not file.is_file() or any(p.startswith(".") for p in file.relative_to(WEB).parts):
            return self.reply(404, {"ok": False, "notice": "文件不存在"}, head=head)
        if file.suffix == ".mp4":
            return self.stream_demo(file, head)
        mime = {".js": "text/javascript", ".webp": "image/webp"}.get(file.suffix) or mimetypes.guess_type(str(file))[0]
        return self.reply(200, file.read_bytes(), mime or "application/octet-stream", head)

    def do_HEAD(self):
        return self.do_GET(head=True)

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ("/api/routes", "/api/geo"):
            return self.reply(404, {"ok": False, "notice": "接口不存在"})
        if self.headers.get("Sec-Fetch-Site") == "cross-site":
            return self.reply(403, {"ok": False, "notice": "不支持跨域请求"})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= 8192 or self.headers.get_content_type() != "application/json":
                raise InputError("请提交 JSON 请求。")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise InputError("请求内容格式错误。")
            result = routes(data.get("polygon")) if path == "/api/routes" else geocode(data.get("address"))
        except (InputError, json.JSONDecodeError) as e:
            return self.reply(400, {"ok": False, "notice": str(e) if isinstance(e, InputError) else "请求格式错误。"})
        except BusyError:
            return self.reply(429, {"ok": False, "notice": "请求较频繁，请稍后重新查询。"})
        except Exception:
            return self.reply(502, {"ok": False, "notice": "高德服务暂未响应，请稍后重试。"})
        return self.reply(200, result)

if __name__ == "__main__":
    host, port = os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer((host, port), Handler)
    print("BeforeRain: http://%s:%d" % (host, port), flush=True)
    server.serve_forever()
