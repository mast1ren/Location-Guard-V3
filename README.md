# Location Guard (V3)

**Location Guard** is a browser extension that allows to protect your location
while using location-aware websites, by adding controlled noise to it.
The previous browser-store links are not an installation source for this fork.
For Firefox, use the local package or the GitHub Actions workflow described below.
The repository-root manifest targets Chromium; Firefox requires the generated manifest.

This Manifest V3 fork is maintained by [Milad Fani](https://github.com/mrfanii) and is based on the
[original Location Guard project](https://github.com/chatziko/location-guard) by Kostas Chatzikokolakis and contributors.
It is distributed under the [MIT License](LICENSE), as permitted by the original project's dual MIT/X11 or CeCILL-B licensing.

## Firefox 手动安装与发布

支持桌面 Firefox **140 或更新版本**。不需要使用旧的浏览器商店链接。

### 立即使用：本地打包、临时安装

只需要 Python 3，不需要安装 Node.js、npm 依赖或执行编译：

```bash
python3 scripts/build_firefox.py
```

Windows 也可以使用 `py -3 scripts/build_firefox.py`。
脚本会生成：

- `dist/firefox/`：Firefox 专用扩展目录。
- `dist/location-guard-v3-3.1.2-firefox-unsigned.zip`：未签名包（文件名随版本变化）。
- 同名 `.zip.sha256`：SHA-256 校验值。

在 Firefox 中安装：

1. 打开 `about:debugging#/runtime/this-firefox`。
2. 点击“临时载入附加组件 / Load Temporary Add-on”。
3. 选择 **`dist/firefox/manifest.json`**。也可以直接选择生成的 ZIP；如果文件选择器不接受 ZIP，解压后选择其中的 `manifest.json`。
4. 在扩展权限中允许访问需要保护的网站，并刷新已经打开的网页。
5. 打开扩展选项，在 **Fixed Location** 选择位置，在 **Options → Default level** 选择 **Use fixed location**。保持 **Fixed location disables geolocation** 勾选，可直接验证固定位置功能。

临时安装的扩展在 Firefox 重启后会被移除，需要重新加载。
这是 [Firefox 的临时安装机制](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)。
**不要直接加载仓库根目录的 `manifest.json`**：Firefox 不支持其中的后台 service worker。

在普通 HTTPS 网站上测试定位，先刷新页面，再触发定位请求。
`about:` 页面和 Mozilla 附加组件等受限网站不适合测试。
这类扩展修改的是浏览器 Geolocation API 返回的位置，不会修改 IP 地址对应的城市。

### 长期使用：Mozilla 签名后安装 XPI

普通正式版 Firefox 长期安装的扩展需要 Mozilla 签名。
**GitHub Release 只是分发文件，不能代替签名；把 ZIP 改名为 XPI 也不能解决。**

可以使用 Mozilla 的 **unlisted / self-distribution** 签名方式：无须在公开商店上架，签名后的 XPI 可通过 GitHub Release 分发。
参见 [Mozilla 官方签名说明](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/#sign-your-extension-for-self-distribution)。

本地签名需要 Node.js 20+（建议 22）、Python 3，以及从 [AMO API credentials](https://addons.mozilla.org/developers/addon/api/key/) 获取的 JWT issuer 和 secret：

```bash
npm ci
npm run test:firefox
npm run build:firefox
npm run lint:firefox
# 在当前环境设置 WEB_EXT_API_KEY 和 WEB_EXT_API_SECRET，再执行：
npm run sign:firefox
```

签名成功后的 XPI 位于 `dist/signed/`。
打开 `about:addons`，点击齿轮 → **从文件安装附加组件 / Install Add-on From File**，选择已签名 XPI。
签名服务可能需要处理或审核，是否通过以 Mozilla 返回结果为准。
验证器会提示现有第三方 UI 库的 `innerHTML` 等警告；这些警告需要在提交时留意，打包成功不代表已通过审核。

### GitHub Actions 打包并发布 Release

工作流文件： [`.github/workflows/firefox-release.yml`](.github/workflows/firefox-release.yml)。

工作流**只允许手动运行**，推送代码或 tag 都不会自动触发。
默认只测试、打包和校验，不向 Mozilla 提交，也不创建 GitHub Release。

只下载临时安装包：将这些修改推送到自己的仓库后，在 **Actions → Firefox package and release → Run workflow** 运行，保持 `sign`、`publish` 关闭。
完成后下载 `firefox-package` artifact，先解压 artifact 外层，再使用其中的 `*-firefox-unsigned.zip` 临时安装。

需要签名包时，在仓库 **Settings → Secrets and variables → Actions** 中配置：

| Secret | 内容 |
| --- | --- |
| `AMO_JWT_ISSUER` | Mozilla API JWT issuer |
| `AMO_JWT_SECRET` | Mozilla API JWT secret |

手动运行时勾选 `sign` 会签名并把 XPI 放进 artifact；缺少凭据时会明确失败。
`sign` 和 `publish` 独立控制，并且默认都关闭；即使选择了 tag 或已配置 Mozilla 凭据，也不会自动签名。

需要发布 Release 时，先创建、推送与 `manifest.json`、`package.json` 版本一致的 `v版本号` tag，
再在 **Run workflow** 中选择该 tag，手动勾选 `publish`：

- 只勾选 `publish`：发布未签名 ZIP 和校验文件，不调用 Mozilla。
- 同时勾选 `sign`、`publish`：先请求 Mozilla 签名，成功后发布已签名 XPI、未签名 ZIP 和校验文件；签名失败则不发布。

普通分支上的手动运行只用于下载 artifact；发布操作要求选定的 tag 与包版本相同。
选择的 tag 应包含此版工作流；旧 tag 会使用其当时保存的工作流定义。
Mozilla 会自动验证提交的包，但可能转入人工审核，不能由工作流强制自动批准。
审批超过签名工具的等待时间时，工作流会超时；Mozilla 端的提交仍保留，可在审批通过后从开发者中心下载已签名 XPI。
第一次签名使用的扩展 ID 为 `location-guard-v3@mast1ren`，后续更新必须保持同一个 ID，并提高两个 JSON 文件中的版本号。
Release 下载后的手动更新仍使用“从文件安装附加组件”；目前没有配置自动更新服务。

### Firefox 包的适配与数据传输

Firefox 构建使用 `background.scripts` 加载共享逻辑和主后台脚本，并使用兼容回调形式的 API。
原仓库中的 `js/background/statistics.js`、`js/content/statistics.js` 和 Chromium 后台入口不会进入 Firefox 包，浏览网址统计不会启动。

选项页和演示页仍会向 OpenStreetMap 请求地图瓦片，并向地址搜索服务发送查询。
这些请求可能披露选中的地图区域或输入的地址，所以 Firefox 清单声明 `locationInfo` 数据传输，并使用 Firefox 140+ 的安装时同意机制。
这不表示定位结果会发送给原有统计服务器。详见 [Mozilla 数据传输声明说明](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)。

如果旧版地图显示 OpenStreetMap 的 `403 Access Blocked`，请重新打包并在 `about:debugging` 中重新载入扩展，再刷新选项页。
Firefox 包通过带有真实 `LocationGuard/版本号` 应用标识的请求加载瓦片，保留浏览器正常 HTTP 缓存及地图版权标注。
扩展页面没有普通网页的 HTTP Referer，不应伪造其他网站的来源或更换身份绕过限制。
具体要求见 [OpenStreetMap 瓦片使用政策](https://operations.osmfoundation.org/policies/tiles/)。

## Frequently Asked Questions

### What is Location Guard?

Websites can ask the browser for your location (via JavaScript). When they do
so, the browser first asks your permission, and if you accept, it detects your
location (typically by transmitting a list of available wifi access points to a
geolocation provider such as Google Location Services, or via GPS if available)
and gives it to the website.

Location Guard is a browser extension that intercepts this procedure. The
permission dialog appears as usual, and you can still choose to deny. If you
give permission, then Location Guard obtains your location and adds "random
noise" to it, creating a fake location. Only the fake location is then given to
the website.

To see Location Guard in action use [this demo](https://browserleaks.com/geo), a
[geolocalized weather forecast](https://darksky.net/), or go to [Google
Maps](https://www.google.com/maps) and press the ![](images/gmaps_dot.png)
button. When the website asks for your location you will see the the
![](images/pin_19.png) icon in the address bar (which also provides
configuration options).

### What kind of privacy does Location Guard provide?

Location Guard provides privacy within a certain _protection area_ by ensuring
that all locations within this area look _plausible_ for being the real one.
This is achieved by adding random noise in a way such that all locations within
the protection area can produce the same fake location with similar probability.
As a consequence, the fake location provides no information to the website for
distinguishing between locations within the protection area.

**Warning:** _background knowledge_ can still be used by websites to guess the
real location within the protection area. For instance, if the protection area
is in the middle of a lake containing only a small island, it will be easy to
infer that the real location is on the island. In scenarios like this you should
choose a higher privacy level or deny disclosing your location at all.

### What are "privacy levels"?

The privacy level determines the amount of noise added to your real location. A
higher level adds more noise, so the fake location will be further away from the
real one. This offers protection within a larger area, but it might make the
service provided by the website less useful.

By default all websites use the "medium" level (this can be changed from the
extension's options). You can select a different level for a specific website
using the ![](images/pin_19.png) icon. For instance, you could select
a lower privacy level for websites that need an accurate location (eg. maps),
and a higher one for websites that only need approximate information (eg.
weather forecast).

For more flexibility, each level can be configured from the _Privacy Levels_
tab. The red circle is the _protection area_: locations in this area look
plausible to be the real one (see "What kind of privacy does Location Guard
provide?" above). The blue circle is the _accuracy_: the fake location will be
inside this circle with high probability (note that the noise is random). Use
the slider to adapt the two areas to your needs.

### What is a "fixed location"?

The privacy level can be set to "Use fixed location". In this case Location
Guard always reports to the website a predefined fixed location that never
changes (instead of generating a fake location by adding noise to the real one).
This offers the highest privacy, since the reported location is completely
independent from the real one, at the cost of very low accuracy.

You can modify the fixed location from the extension's options (Fixed Location
tab). Frequently used locations can be saved there and selected again later.

When using a fixed location, the browser's geolocation is not performed at all.
This offers better privacy, since the list of wifi access points is not
transmitted to Google's servers. However, it has the side effect that the
_permission dialog is not displayed at all_. This behaviour is usually
acceptable when the fixed location is dummy, but it can be modified if you wish.

### Why some websites detect my location although I use Location Guard?

Some websites detect your location based on your [IP
address](https://en.wikipedia.org/wiki/IP_address) (a numerical label associated
with every device on the Internet), which is visible to all websites you visit.
However, most of the time this type of geolocation is _not accurate_ and is
limited to the city or postal/zip code level. Examples of such websites are
[iplocation.net](https://www.iplocation.net/) and
[tracemyip.org](https://www.tracemyip.org/).

Location Guard does not protect your IP address; it hides the location revealed
by the browser through the JavaScript API, which is usually _very accurate_.
More information about how the browser obtains your location can be found
[here](https://www.mozilla.org/firefox/geolocation/).

To hide your IP address you need to use some anonymous communication system such
as [Tor](https://www.torproject.org/). Note, however, that even if your IP
address is hidden, your browser can still reveal your location through
JavaScript, so you need to also use Location Guard.

### How Location Guard uses my information?

Location Guard takes your privacy seriously! First, the extension itself has no
"special permission" to access your location, it can obtain it only when a
website asks for it and only if you allow access in the permission dialog.

Location Guard's protection logic runs locally and does not send your detected
location to a Location Guard server. A website requesting geolocation receives
the protected location selected by the extension.

The options and demo maps load map tiles from OpenStreetMap, and address
searches use OpenRouteService. Opening a map around your current location can
therefore reveal the viewed map area to those providers through the requested
tile coordinates. Avoid the "current location" map control if you do not want
to make those requests.

Location Guard also never stores your real location. The _fake_ location is
cached for a small period of time; if a website asks for your location during
this time the cached fake location will be returned. This improves privacy by
avoiding to generate too many fake locations which would be centered around the
real one. The cache period can be configured from the extension's options
(Privacy Levels tab) and there is also a button to delete the cache.

### What is the technology behind Location Guard?

Location Guard is a product of research carried out at the Ecole Polytechnique of Paris,
CNRS and Inria. It is based on work by [Miguel Andrés](http://www.lix.polytechnique.fr/~mandres),
[Nicolás Bordenabe](https://www.nbordenabe.me/),
[Kostas Chatzikokolakis](https://www.chatzi.org/),
[Catuscia Palamidessi](http://www.lix.polytechnique.fr/~catuscia/) and
[Marco Stronati](http://www.stronati.org/).

Location Guard implements a [location obfuscation](https://en.wikipedia.org/wiki/Location_obfuscation)
technique based on adding noise from a 2-dimensional
[Laplace distribution](https://en.wikipedia.org/wiki/Laplace_distribution).
This method can be formally shown to provide a privacy guarantee which is a variant
of [Differential Privacy](https://en.wikipedia.org/wiki/Differential_privacy).
More details can be found in the [CCS'13 paper](http://arxiv.org/abs/1212.1984),
or in the [PhD thesis](https://pastel.archives-ouvertes.fr/tel-01098088/document)
of Nicolas Bordenabe.

#### Complete list of publications related to Location Guard

##### Theses

* **Measuring Privacy with Distinguishability Metrics: Definitions, Mechanisms and Application to Location Privacy**.  
  N. Bordenabe.
  _PhD dissertation_, École Polytechnique, Paris, 2014.
  [SIGSAC Doctoral Dissertation Award 2015](http://www.sigsac.org/award/diss-awards.html).
  [[pdf](https://pastel.archives-ouvertes.fr/tel-01098088/document)]

* **Designing Location Privacy Mechanisms for flexibility over time and space**.
  M. Stronati.
  _PhD dissertation_, École Polytechnique, Paris, 2015. [[pdf](https://pastel.archives-ouvertes.fr/tel-01243295/document)]

##### Papers

* **Geo-Indistinguishability: Differential Privacy for Location-Based Systems**.  
  M. Andres, N. Bordenabe, K. Chatzikokolakis and C. Palamidessi.  
  _Proc. of CCS '13_, ACM, pp. 901-914, 2013. [[report](http://arxiv.org/abs/1212.1984)]
* **Broadening the Scope of Differential Privacy Using Metrics**.  
  K. Chatzikokolakis, M. Andres, N. Bordenabe and C. Palamidessi.  
  _Proc. of PETS '13_, Springer, LNCS 7981, pp. 82-102, 2013. [[report](http://hal.inria.fr/hal-00767210)]
* **A Predictive Differentially-Private Mechanism for Mobility Traces**.  
  K. Chatzikokolakis, C. Palamidessi and M. Stronati.  
  _Proc. of PETS '14_, Springer, LNCS 8555, pp. 21-41, 2014. [[report](http://arxiv.org/abs/1311.4008)]
* **Optimal Geo-Indistinguishable Mechanisms for Location Privacy**.  
  N. Bordenabe, K. Chatzikokolakis and C. Palamidessi.  
  _Proc. of CCS '14_, ACM, pp. 251-262, 2014. [[report](http://arxiv.org/abs/1402.5029)]
* **Geo-indistinguishability: A Principled Approach to Location Privacy**.  
  K. Chatzikokolakis, C. Palamidessi and M. Stronati.  
  _Proc. of ICDCIT '15_, Springer, LNCS 8956, pp. 49-72, 2015. [[report](http://hal.inria.fr/hal-01114241)]
* **Constructing elastic distinguishability metrics for location privacy**.  
  K. Chatzikokolakis, C. Palamidessi and M. Stronati.  
  _PETS'15 / PoPETs_, De Gruyter Open, 2015(2): 156-170, 2015. [[report](http://arxiv.org/abs/1503.00756)]
