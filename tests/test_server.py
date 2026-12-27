"""python3 -m unittest discover -s tests    (no upstream requests)"""
from unittest import TestCase, mock
from urllib.parse import parse_qs, urlsplit
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import json
import threading
import server


class ServerTest(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.worker = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.worker.start()
        cls.base = "http://127.0.0.1:%d" % cls.httpd.server_port

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.worker.join()
        cls.httpd.server_close()

    def setUp(self):
        server._recent.clear()
        server._cache.clear()
        config = mock.patch.multiple(server, QIANYU="test-qianyu-credential", WEBKEY="")
        config.start()
        self.addCleanup(config.stop)
        request = mock.patch.object(server, "upstream")
        self.request = request.start()
        self.addCleanup(request.stop)

    def post(self, path, obj):
        req = Request(self.base+path, data=json.dumps(obj).encode(), headers={"Content-Type":"application/json"})
        with urlopen(req,timeout=3) as resp:
            return json.load(resp)

    @staticmethod
    def route_payload(web=False):
        path = {"distance":"3000", "steps":[{"polyline":"118.1,24.5;118.2,24.6"},
                                             {"polyline":"118.2,24.6;118.2,24.7"}]}
        if web:
            path["cost"]={"duration":"481"}
        else:
            path["duration"]="481"
        payload={"status":"1","route":{"paths":[path]}}
        return payload if web else {"code":0,"data":payload}

    def test_config_has_no_service_key(self):
        with urlopen(self.base+"/api/config",timeout=3) as resp:
            payload=resp.read()
            self.assertNotIn(server.QIANYU.encode(),payload)
            self.assertTrue(json.loads(payload)["qianyu"])
        for path in ["/.env","/server.py","/%2e%2e/.env"]:
            with self.assertRaises(HTTPError) as fail:
                urlopen(self.base+path,timeout=3)
            self.assertEqual(fail.exception.code,404)
            fail.exception.close()

    def test_qianyu_and_cache(self):
        self.request.return_value=self.route_payload()
        result=self.post("/api/routes",{"polygon":[]})
        self.assertEqual(len(result["routes"]),3)
        self.assertEqual(result["routes"][0]["minutes"],9)
        self.assertEqual(len(result["routes"][0]["path"]),3)
        self.assertEqual(self.request.call_count,3)
        self.post("/api/routes",{"polygon":[[118.1,24.5],[118.15,24.5],[118.2,24.6]]})
        self.assertEqual(self.request.call_count,3)
        call=self.request.call_args.args[0]
        self.assertEqual(json.loads(call.data)["request"]["mode"],"driving")
        self.assertIn("/qianyu/lbs/direction",call.full_url)

    def test_web_avoidance(self):
        self.request.return_value=self.route_payload(web=True)
        with mock.patch.object(server,"WEBKEY","test-web-credential"):
            result=self.post("/api/routes",{"polygon":[[118.1,24.5],[118.15,24.5],[118.2,24.6]]})
        self.assertEqual(result["routes"][0]["minutes"],9)
        params=parse_qs(urlsplit(self.request.call_args.args[0]).query)
        self.assertEqual(len(params["avoidpolygons"][0].split(";")),3)
        self.assertEqual(params["show_fields"],["cost,polyline"])

    def test_only_xiamen(self):
        match={"adcode":"110101","coordinate":{"longitude":116,"latitude":40},"formattedAddress":"其他城市"}
        self.request.return_value={"code":0,"data":{"geocodes":[match]}}
        with self.assertRaises(HTTPError) as fail:
            self.post("/api/geo",{"address":"外地地点"})
        self.assertEqual(fail.exception.code,400)
        fail.exception.close()
        match.update(adcode="350206",formattedAddress="厦门市内地点",coordinate={"longitude":118,"latitude":24.5})
        result=self.post("/api/geo",{"address":"湖里区"})
        self.assertEqual(result["coord"],[118.,24.5])

    def test_no_credentials(self):
        with mock.patch.object(server,"QIANYU",""):
            self.assertEqual(self.post("/api/routes",{})["routes"],[])
            self.assertFalse(self.request.called)

    def test_rate_ceiling(self):
        for i in range(24):
            server.cached(("unique",i),10,lambda:1)
        with self.assertRaises(server.BusyError):
            server.cached(("unique",25),10,lambda:2)
        self.assertEqual(server.cached(("unique",1),10,lambda:3),1)

class VideoTests(TestCase):
    def test_demo_range_and_seek(self):
        http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            url = "http://127.0.0.1:%d/demo.mp4" % http.server_port
            file = server.WEB / "demo.mp4"
            size = file.stat().st_size
            for spec, pos, length in [("0-15", 0, 16), ("-8",size-8,8), (f"{size-4}-",size-4,4)]:
                with urlopen(Request(url, headers={"Range": "bytes="+spec}), timeout=3) as r:
                    self.assertEqual(r.status,206)
                    self.assertEqual(r.headers["Content-Range"], f"bytes {pos}-{pos+length-1}/{size}")
                    with file.open("rb") as src:
                        src.seek(pos)
                        self.assertEqual(r.read(),src.read(length))
            with self.assertRaises(HTTPError) as err:
                urlopen(Request(url, headers={"Range": "bytes=50-2"}), timeout=3)
            self.assertEqual(err.exception.code,416)
            err.exception.close()
        finally:
            http.shutdown()
            http.server_close()
            thread.join()
