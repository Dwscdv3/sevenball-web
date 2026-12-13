# 本地构建

## 规则测试

安装 Node.js 20 或更高版本，执行 `node --test test/classic.test.cjs test/modern.test.cjs`。测试不需要外部依赖或游戏资源。

## 准备资源

使用 Python 3.11 和 Pillow 12。请只使用有权使用的素材。以下步骤针对 Windows 版《七色彩珠》V1.0。

1. 将原程序的 Delphi 二进制窗体资源放在 `work/Form1.dfm`（TPF0 格式）。运行 `python tools/extract_assets.py`，导出图块、窗体布局、按钮、图标和文字到 `web/src/assets/`。
2. 在 Windows 上准备宋体、黑体和 MS Sans Serif，运行 `python tools/make_text.py`。脚本通过 GDI 绘制固定文字并校验像素。字体或抗锯齿设置不一致时，需要提供匹配的 `labels.png` 和 `labels.json`。
3. 在 `web/src/assets/` 下放入自备的 `ding.wav` 提示音。

## 生成网页

在仓库根目录运行 `python tools/build_web.py` 生成标准版。加上 `--release` 同时生成两份最小化版，需在 PATH 中提供 FFmpeg，并使用支持 WebP 的 Pillow。脚本会对无损图像和压缩数据做回读校验。输出文件在 `web/` 下。

安装 Playwright 和 Microsoft Edge 后可运行 `python test/modern_browser.py --quick`，离线检查触摸、拖动、悔棋和存档。
