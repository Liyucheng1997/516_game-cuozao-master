# 搓澡师傅

第一人称 3D 搓澡模拟器。东风大众浴池，一张床，一条巾，一桶热水，从新来的学徒干到搓澡宗师。

在线玩：https://liyucheng1997.github.io/516_game-cuozao-master/ （第一次打开要下载约 30 MB 的模型和代码，建议用带独立显卡的电脑）

本地玩：双击 `启动游戏.bat` 就能玩（需要 Node.js；第一次会自动安装依赖并打包）。开发时用 `npm run dev`，地址是 http://localhost:5516 。

## 操作

| 按键 | 作用 |
|---|---|
| 按住左键拖动 | 搓、浇水、抹浴液；来回一样长、快慢一样匀会“顺手”，下泥更快 |
| 滚轮 | 调力道，左侧绿框是客人喜欢的劲儿 |
| 1 ~ 5 | 搓澡巾、水瓢、浴液/奶浴/海盐、敲背、拔罐 |
| R / 按住 Q | 涮搓澡巾 / 巡检没搓净的地方 |
| F / G | 拍两下让客人翻身 / 完活 |
| Z X | 接客人的话茬 |
| A D，或光标移到屏幕两侧 | 沿床边挪步 |
| 按住右键 | 抬头看看四周 |
| Esc | 暂停、音量、画质 |

进度存在浏览器的 localStorage 里。

## 代码

- `tools/sculpt/`：人体和手的雕刻器。用 SDF 写解剖结构，`npm run sculpt` 烘焙成 `public/models/*.bin`（`node tools/sculpt/bake.mjs normal 4.2 nolo` 只烘一种体型）。
- `src/character/`：加载、骨骼姿势、皮肤着色器（泥垢、泥屑、泛红、水膜、泡沫、罐印都是逐顶点状态）。
- `src/play/`：手和手臂、搓澡手感、泥条、水。
- `src/world/`：澡堂场景和程序化贴图。
- `src/game/data.js`：客人、台词、价格、道具。改了台词后重跑 `tools/voice/gen.py` 补配音（用本机 F5-TTS）。
- `src/audio/`：全部音效由 WebAudio 合成。
- `tools/shots/`：自动试玩和截图脚本，`node tools/shots/play.mjs 天数 第几位 前缀` 会自己搓完一位客人。
