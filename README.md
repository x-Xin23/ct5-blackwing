# CT5-V Blackwing · 3D 互动展厅

[打开在线展厅](https://x-xin23.github.io/ct5-blackwing/) · [驾驶席](https://x-xin23.github.io/ct5-blackwing/?view=interior&s=1) · [高清图集](https://x-xin23.github.io/ct5-blackwing/?view=gallery)

![黑色 CT5-V Blackwing](./img/cover.jpg)

独立制作的 2026 美规 CT5-V Blackwing 六速手动版三维可视化作品。

- 拖动或触摸旋转车身，滚轮或双指缩放。通过缩略图或键盘左右键切换视角。
- 支持九种车色、自选色、光泽度与金属感调节，以及三种环境光、车灯和自动环绕。
- 内饰提供 12 个观察位置，支持环视、缩放、补光和屏幕亮度调节。
- 分享链接和二维码在浏览器内生成，保留选定的漆面与视角。相机按钮可保存 PNG。
- 图集使用单独的 WebP 照片，直接访问图集无需加载三维网格。

## 运行

静态网页，无需构建。可在本目录启动本地 HTTP 服务，例如 `python -m http.server 8080 --bind 127.0.0.1`，然后访问 http://127.0.0.1:8080/ 。推荐支持 WebGL 2 与 DecompressionStream 的新版本浏览器。GitHub Pages 从 main 分支根目录发布。

模型使用 Sculta 轮组与参数曲面构建。网页资源 ct5.bin 为 gzip 压缩的 GLB，使用 EXT_meshopt_compression，含 1,352,212 个三角面。静态图由同一模型在 Cycles 中渲染。依赖 Three.js、meshoptimizer、QR Code Generator 和 Lucide，相关许可见 [NOTICES](./lib/NOTICES.txt)。

造型与配色参考[凯迪拉克美规车型资料](https://www.cadillac.com/sedans/ct5-v-blackwing)。本项目与品牌官方无关联。车型、漆面、套件和车机界面为视觉模拟。品牌与相关标识归各自权利人所有。
