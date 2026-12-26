# PageParcel 2.0

[English](README.md) · **简体中文**

[下载单文件 PageParcel.html](https://github.com/Neutralizer-0618/PageParcel/raw/refs/heads/main/PageParcel.html) · [查看源码](https://github.com/Neutralizer-0618/PageParcel) · [提交私密反馈](https://docs.google.com/forms/d/e/1FAIpQLSdrw2TUuxfJl4pZ7hjx17J7G0UuLERHxyn4YRcWcM23tD3BMw/viewform?usp=pp_url&entry.116500054=PageParcel&hl=en)

用浏览器离线整理网页、PDF、台本和字幕。把 SingleFile 保存的网页拖进来，导出有正文、原图和位置索引的 ZIP。每张重复图片在同一份文档内只保存一次，正文里每次出现的位置分别保留。

打开后默认显示英文。点击右上角的 **中文** 可切换为中文，点击 **English** 可切回英文。已选择的文件和已经生成的压缩包会保留。导出时选择的语言也用于阅读页，原文保持不变。

## 第一次用

1. 下载 **PageParcel.html**，在新版桌面 Chrome 里打开。工具本身只有这一个文件，无需安装依赖或运行服务器。
2. 点「试用图文网页」，或选取一批本地文件。选「图文包」，点「切分并下载 ZIP」。如果下载未自动开始，可以点「再次下载」。
3. 在文件名旁点「查看图文」，抽查每处引用和上下文。示例网页里有两张布样和三处引用。
4. 完整解压 ZIP 后，每份输入都有独立的编号目录。打开其中的 **READ.html**，点缩略图跳至原文，点正文中的图查看大图。移动文件时请保留目录结构。

![PageParcel 文件选择和导出选项](docs/preview.png)

## 收集 SingleFile 网页

在目标页展开所需章节、讨论和图片，滚动至内容加载完成，用 [SingleFile](https://github.com/gildas-lormeau/SingleFile) 保存常规单文件 HTML，再把文件拖入 PageParcel。网页导入无需先打印成 PDF。支持 UTF-8 的 .html 和 .htm。普通 HTML 没有内嵌的外链图片不会自动下载。

- 默认清理导航、部分侧栏、表单和页脚。角色资料或图片集中在侧栏时，可取消清理后重试。
- 默认过滤长边小于 96 px 或短边小于 8 px 的图片。小尺寸头像、道具图很重要时，选「保留全部尺寸」。图像去重只合并字节相同的文件。
- 支持常见内嵌图片、部分 srcset、SingleFile 重复图片变量、静态背景图和内嵌视频封面。匹配浏览器能解码的 PNG、JPEG、WebP、GIF、AVIF、BMP 时保留嵌入的文件字节。可解码的 SVG 图片会转成 PNG。
- 按清理后网页的文档顺序提取。不会运行原网页脚本、加载远程资源或恢复动态排版。压缩归档、未加载内容、独立资源文件夹、内联 SVG 元素、伪元素、画布、嵌套网页和复杂 CSS 可能无法提取。缺图清单仅覆盖解析器发现的引用。
- PDF 可提取常见嵌入位图并转为 PNG。图片按原页关联，在阅读页里放到对应页文字前。剪裁、叠加、旋转和矢量图请对照原件。纯图片文件也可以生成图文包，此时 TXT 可能为空。

## 选择输出

| 导出方式 | 输入 | 用途 |
| --- | --- | --- |
| 图文包（默认） | HTML、PDF、TXT、MD、SRT、ASS | 网页和 PDF 可提取图片，正文同时输出 TXT、带图 Markdown 和离线阅读页 |
| 文字 TXT | 同上 | 只导出提取到的文字和索引。直接导入的文本文件需为 UTF-8，保留原有对白和时间码 |
| 原版 PDF | PDF | 按页复制图文，适合画册和扫描本。默认每份 20 页 |

TXT 和图文包均按 UTF-8 字节数限制每份 **TXT** 大小，默认 12 KiB，可自定义 1–1024 KiB。选 960 KiB 可以尽量保留整本。程序优先寻找章节、场景、空行、换行或句子结尾，超长连续文本会在字符边界切开。一个章节可能跨卷，短章节也可能合卷。Markdown 加入了图片路径和转义字符，大小可能超过同卷 TXT。作为纯文本输入的 Markdown 不解析外部资源。

## 压缩包与位置约定

每份输入均有独立的编号目录，例如 `001_Atlas-demo`。同名输入也可以同时打包。每个目录按所选导出方式含有以下文件。

- `READ.html` 是不含脚本的图文阅读页。原网页的 HTML、CSS 和脚本不会直接移入阅读页。
- `WITH_IMAGES/0001.md` 等按卷保留图片引用，使用相对路径指向 `IMAGES/`。请勿只移动单个 Markdown 文件。
- `IMAGES/img0001.png` 等为文档内的去重图片。
- `TEXT/0001.txt` 等是普通文本卷。
- `REVIEW/0001.txt` 等是待复核的整套文本卷。遇到扫描识别、短页、疑似乱码、空页或强制断点时会使用这个目录。检查通过后即可照常阅读。
- `PDF/0001_p1-20.pdf` 等保留页面，文件名标明原页范围。
- `index.json` 记录来源文件名、可用时的 SHA-256、页数及分卷清单。书的 PDF 页码从文件第一页开始，可能与印刷页码不同。文字索引还包含复核原因、OCR 页码与置信度，以及页首和建议续读位置。位置按合并文本的 Unicode 码点计，从 0 开始，结束位置不包含在内。

按顺序拼接 TXT 时直接拼接文件内容，卷间无需再插入换行。PDF 文字提取会在原页之间加两个换行。程序会检查拼接后的内容与提取结果一致。分卷 PDF 会重新打开核对页数。

### 图文包索引 v2

程序读取时以 `index.json` 为准，按 `mode` 选择 TEXT 或 REVIEW。只导入一套正文，避免重复索引。图文位置以解码后的 TXT 为基准，不能对有转义符的 Markdown 直接套用偏移。

| 字段 | 含义 |
| --- | --- |
| `images[]` | 文件 ID、相对路径、类型、像素尺寸、字节数、可用时的 SHA-256 和转换方式 |
| `figures[]` | 每次出现的 ID、image_id、文件路径、part、offset、part_offset、前后各至多 80 个码点的原文。图片重复时会有多个 ID 指向同一个 image_id |
| `attachment = html_position` | 网页文档中的插入点，附可用的 section、caption、alt 和元素类型。此位置表示图文邻近关系 |
| `attachment = pdf_page` | page 从 1 起算，offset 为页首，related_parts 列出覆盖同一页的卷。前后文限制在同页内 |
| `parts[].figure_ids` | 这卷包含的引用 ID，按出现顺序排列。跨卷 PDF 图片只插入页首所在卷 |
| `missing_images[]`、`filtered_images` | 缺图位置和失败原因、过滤的小图出现次数 |

每个引用都满足 `offset = 对应卷.start + part_offset`。调取图片时用 `figure.image_id` 查 `images[].id`，或直接用 `figure.file` 读取文档目录中的本地图片。用索引前请检查路径和文件是否存在。

## 使用边界

点击顶部的 **反馈** 会在新标签页打开 Google 表单，需要联网。表单为英文，可以用中文填写。其他访客看不到你的回复。PageParcel 不会向表单发送文档、文件名或提取的内容。文档处理仍可离线进行。

- 扫描页自动识别使用内置的简体中文和英文 OCR。自动模式检查字数很少、文字提取异常或含乱码标记的页面。有文字层的图文混排页可能漏掉图内文字，可选「全部页面使用 OCR」。清晰的电子版优先用「仅提取现有文字」。
- 文字提取可能出现错字、分栏或并列对白顺序问题。抽查书首、书中、书尾和分卷接缝。要看原图、表格和排版，可以额外导出一套 PDF。
- 不提供密码解锁。损坏、特殊编码或受保护的文件可能无法处理。PDF 分卷不保证保留交互表单、签名和书签。超大文件或扫描书可能耗时较长，内存不足时请分批处理。
- 单文件版内置解析器、OCR 和压缩组件。没有远程转换、分析统计或上传接口。ZIP 未加密，包含文件名、正文、图片和可能的图像元数据。默认不单独记录来源网址。可勾选写入来源，去除网址凭据、查询参数和片段后，网址路径仍可能包含隐私。请妥善保存。关闭页面会清除页面内的处理状态，已下载的文件会保留。

## 从源码构建

使用 Node.js 24。在项目根目录执行以下命令。首次安装依赖需要联网，生成的 HTML 可单独拷走。

```sh
npm ci --omit=optional --ignore-scripts
npm test
npm run build
```

`template.html` 是构建模板。完成后打开 `PageParcel.html`。切分逻辑在 `engine.js`，浏览器处理流程在 `app.js`。网页解析在 `web-book.js`，图片解码与去重在 `pictures.js`，PDF 图片提取在 `pdf-pics.js`，图文索引与阅读页在 `illustrated.js`。

### 离线验收

可选的浏览器集成测试用 Python 3 和 Playwright 运行。已有 Chromium 时可通过环境变量 `CHROMIUM_PATH` 指定路径，跳过安装浏览器的步骤。测试数据在本地生成，不依赖外部网页。

```sh
python -m pip install playwright
python -m playwright install chromium
python browser_test.py
```

手动检查时，断开网络，在新浏览器窗口打开成品。用内置示例导出文字并核对三页顺序。切换到原版 PDF，设每卷 1 页并确认得到 3 个单页文件。另用纯扫描本检查待复核提示，再用一份受密码保护的文档确认能明确报错。批量处理时核对失败项没有混入 ZIP。

### 依赖

PDF.js、pdf-lib、Tesseract.js、Tesseract.js Core、简体中文及英文语言数据、fflate。版本见锁文件，组件许可说明见页面底部「开源组件」。
