<a href="http://36.140.247.61:18080/beforerain/"><img src="docs/cover.jpg" width="100%" alt="BeforeRain 雨前防损调度沙盘｜暴雨前 4 小时，300 辆车怎么转？"></a>

<p align="center">
  <a href="http://36.140.247.61:18080/beforerain/sandbox.html?guide=1"><img src="docs/start.png" width="175" alt="开始引导演练"></a>&nbsp;&nbsp;
  <a href="http://36.140.247.61:18080/beforerain/#demo"><img src="docs/video.png" width="175" alt="观看演示 · 02:12"></a>&nbsp;&nbsp;
  <a href="https://github.com/qwwzdyj/BeforeRain/archive/refs/heads/main.zip"><img src="docs/code.png" width="175" alt="下载完整源码"></a>
</p>

**350 个车位，为什么 300 辆车还是转不完？** 每送走一批车，司机还得坐接驳车回来。路上多花的几分钟，会消耗下一批车的发车时间。

BeforeRain 是为汽车经销商设计的雨前调度沙盘。你可以用高德千舆复核车程，在地图上标出积水区，比较不同增援方案，最后导出每组司机的发车清单。

<a href="http://36.140.247.61:18080/beforerain/#demo"><img src="docs/walkthrough.gif" width="100%" alt="实操片段：同步高德驾车路线、模拟积水、增援并回放批次"></a>

<p align="center"><a href="http://36.140.247.61:18080/beforerain/">项目首页</a>　·　<a href="http://36.140.247.61:18080/beforerain/sandbox.html">直接进入沙盘</a>　·　<a href="docs/preview.png">高清截图</a>　·　<a href="安装与操作说明.txt">安装与操作说明</a></p>

## 跟着做一次厦门演练

打开 [四步引导](http://36.140.247.61:18080/beforerain/sandbox.html?guide=1)，从湖里库存中心出发。你有 **15 名司机、3 辆接驳车、6,000 元停车预算**，作业时间是 14:00 至 18:00。

| 步骤 | 你来操作 | 这一步要回答什么？ |
| :--- | :--- | :--- |
| [01　配置资源](web/guide/1.webp) | 试算增派 4 名司机 | 预设车程下，预计抵达量能否从 255 辆提高到 300 辆？ |
| [02　复核路线](web/guide/2.webp) | 恢复 15 名司机，同步高德千舆 | 换成查询时的驾车用时，原来的人手还够吗？ |
| [03　模拟积水](web/guide/3.webp) | 暂停 A 线，保留 B、C 两场 | 受阻后到底缺司机、接驳车，还是接收车位？ |
| [04　交付计划](web/guide/4.webp) | 试算增援，查看报告，导出 CSV | 各组何时发车、去哪里、几点返场？ |

**换你试试。** 在自由沙盘里点「模拟积水」，保持风险区不变，将下面一句话粘贴到决策助手：

```text
B车位增加60个，司机增至42名，接驳车增至6辆
```

## 高德路线怎样改变决策？

录屏中，司机和车辆数量不变，仅将三条路线的单程用时从 **5 / 7 / 8 分钟**改为千舆返回的 **10 / 11 / 20 分钟**，预计按时抵达量就少了 **95 辆**。

| 预设车程 | 高德路线复核 | 模拟 A 线积水 | 增调人车与车位 |
| :---: | :---: | :---: | :---: |
| **255 辆** | **160 辆** | **140 辆** | **300 辆** |

最后一轮共排出 **44 批**，预计末批 **17:44** 抵达，停车费 **¥5,520**。以上是该次录屏的演练结果，不是固定输出。各次查询可能返回不同的时间和路线。

### 能力与数据来源

| 能力 | 用途 | 实现位置 |
| :--- | :--- | :--- |
| [高德千舆 · 地理编码](https://lbsai.amap.com/open-api) | 输入厦门候选地址，核对坐标、行政区和匹配层级 | [服务端](server.py) · `geo` |
| [高德千舆 · 驾车规划](https://lbsai.amap.com/open-api) | 获取三组起终点之间的里程、时间、路线折线 | [服务端](server.py) · `direction` |
| [高德 URI API](https://lbs.amap.com/api/uri-api/guide/embedded-map/embedded-route) | 在高德地图复核路线，手工回填单程时间 | [路线复核](web/app.js) |
| 本地调度引擎 | 解析中文指令、剔除相交线路、排班并比较增援效果 | [调度算法](web/engine.js) · [交互地图](web/map.js) |

> [!NOTE]
> 默认底图为自绘示意图。库存、车场别名、价格、车位和积水属于模拟条件。画区会排除相交路线，不代表高德实时灾情或自动绕行。出车前仍需核验道路和场地安全。

## 本地运行

**免安装**　[下载源码包](https://github.com/qwwzdyj/BeforeRain/archive/refs/heads/main.zip) 并解压，打开 `双击体验.html`。点击右上角「演练引导」，无需联网也可使用样例时长完成排班、绘区、回放和导出。

**完整网站**　需要 Python 3.9+，只使用标准库。

```bash
git clone https://github.com/qwwzdyj/BeforeRain.git
cd BeforeRain
python3 server.py
```

访问 [localhost:8080](http://127.0.0.1:8080/)。Windows 可使用 `py -3 server.py`。如需在线算路，把 [config.example](config.example) 复制为 `.env`，填写自己的 `QIANYU_API_KEY` 并重启服务。密钥留在服务端，不放进 `web/` 或 Git。

<details>
<summary><strong>怎样计算每一批车的出发时间？</strong></summary>

每台接驳车配独立驾驶员，可另带回最多 7 名移车司机。假设回程与去程等时，每批交接 2 分钟。例如单程 10 分钟，14:00 发车，14:10 抵达，14:22 才能再次出发。末批只要求在截止前抵达。

引擎比较 6 种启发式策略，优先选择按时抵达数更多的方案，再比较停车费和末批到场时间，不保证全局最优。成本只统计停车费，不含人力和燃油。每次修改都会从原始库存重排，模拟过程不会操作真实车辆。

</details>

<details>
<summary><strong>可选扩展、测试与离线版构建</strong></summary>

- `AMAP_WEB_KEY`：配置后，可在画区后重新同步，向高德 Web 服务驾车规划 2.0 提交 `avoidpolygons`，再对返回路线做相交复查。
- `AMAP_JS_KEY` 与 `AMAP_JS_SECURITY_CODE`：受控开发环境的可选高德 JS API 2.0 底图配置，公开部署请按高德要求使用安全代理。
- 始终使用独立的服务密钥。服务端仅提交候选地址或固定起终点，调度输入在浏览器本地处理。

```bash
node --test tests/engine.mjs                 # Node.js 22.7+，含 500 组随机约束校验
python3 -B -m unittest discover -s tests     # 接口、离线回退、视频章节跳转
python3 scripts/build_offline.py            # 重新生成双击体验.html
```

中文指令采用可解释的本地规则。图标许可见 [Lucide](web/LICENSE-Lucide.txt)。

</details>
