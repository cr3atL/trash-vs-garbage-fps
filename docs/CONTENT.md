# 垃圾 VS 垃圾 · 素材与许可

## 战况背景

场景由 Three.js 实时绘制。退货港的桥梁、仓库、起重机、装甲垃圾车、飞天浴缸、各兵种垃圾桶、武器、改件和道具，以及幸福花园的街区均由项目内三维几何构件拼装。港区路牌、道具贴纸和街区招牌用文字排版。战术地图按实际地形数据绘制。

首页展示退货港，吊运公厕的演示镜头使用同一套游戏模型，菜单阶段不推进战局。配装台和第一人称模型共用武器与改件构件。拼单卡片由游戏内零件在配装台上实时渲染。金袋、飞索、吸盘和降落伞均由项目几何体构成。展示截图由浏览器直接截取游戏画面。未使用生成式 AI 图片或 AI 改图。

### 照片和纹理

下表记录本版全部外部位图。前四项来自 [Poly Haven 的 CC0 素材库](https://polyhaven.com/license)，最后一张照片采用原页声明的 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。仅使用已有照片和摄影纹理，按用途做常规裁剪、缩放、调色与格式转换。文件均在 `assets/` 内，运行时不访问素材站。

| 文件与用途 | 原始素材与作者 | 本地处理 |
| --- | --- | --- |
| `sky.webp` 天空 | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) · Greg Zaal、Jarod Guest | 色调映射 JPG 取等距柱状全景，宽 3072，亮度 ×1.12，饱和度 ×1.5，转 WebP |
| `asphalt.webp` 沥青 | [Asphalt Floor](https://polyhaven.com/a/asphalt_floor) · eye-candy.xyz | 漫反射 JPG，宽 1024，饱和度 ×0.18，转 WebP |
| `concrete.webp` 墙面 | [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) · Charlotte Baglioni 摄影、Dario Barresi 处理 | 漫反射 JPG，宽 768，亮度 ×1.55，饱和度 ×0.18，转 WebP |
| `rust.webp` 标题和菜单底纹 | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) · Rob Tuytel | 漫反射 JPG，宽 512，亮度 ×0.94，饱和度 ×0.7，转 WebP |
| `hippo.webp` “河马口腔” | [‘JAWS’ of the Hippo](https://commons.wikimedia.org/wiki/File:%27JAWS%27_of_the_Hippo..JPG) · Rudolph.A.Furtado，2013-12-11 | 从 1600 × 1200 原片的 (321, 17) 起裁取 837 × 971，等比缩至宽 432，转 WebP。广告文字在场景内另排 |

## 字体、图标、程序与声音

- **得意黑**　[atelierAnchor，Smiley Sans v2.0.1](https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1)。发行包内的 `SmileySans-Oblique.ttf.woff2` 仅改文件名为 `smiley.woff2`。[SIL OFL 1.1 全文](../assets/Smiley-LICENSE.txt)。
- **界面图标**　[Lucide](https://github.com/lucide-icons/lucide) 0.468.0，ISC，含 Feather 的 MIT 许可部分。调用现成图标，按界面设置尺寸、颜色和线宽。
- **运行库**　[Three.js](https://github.com/mrdoob/three.js) 0.188.0，MIT。[Rapier 3D](https://github.com/dimforge/rapier.js) 0.21.0，Apache-2.0。浏览器内嵌 WebAssembly。
- 游戏首页「素材与许可」可离线查阅作者信息和上述字体、图标、运行库的许可文本。构建工具及自动化测试工具不进入游戏包。
- **声音**　`src/sound.ts` 以 Web Audio 实时合成喇叭、推力、开火、撞击与结算提示，无外部音频。
