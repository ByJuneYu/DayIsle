# 日屿 1.0 源码与构建

使用步骤和产品设计说明见同目录的 `README.md`。本包用于继续开发和验证 Windows x64 桌面版。普通使用只需要已构建的 `日屿.exe` 及电脑上的运行组件。

## 环境

- Windows x64，.NET Framework 4.8 和 Microsoft Edge WebView2 Runtime。
- 使用系统的 `Framework64\v4.0.30319\csc.exe` 编译 WinForms。构建脚本使用 PowerShell。
- 开发时使用 Node.js 24、npm 和 `package-lock.json` 锁定的依赖。首次还原依赖需要连接 npm 和 NuGet。
- 自动化界面检查调用本机 Edge。默认路径为 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`，如有不同，可将环境变量 `EDGE_EXE` 指向本机 Edge 可执行文件。

## 构建

在解压后的项目根目录打开 PowerShell，依次执行以下命令。

```powershell
npm.cmd ci
.\build.ps1
npm.cmd run docs
```

桌面程序输出到 `build\DayIsle.exe`，可以将文件重命名为 `日屿.exe`。独立的离线图文说明输出到 `build\README.html`。第一次构建时脚本会获取固定版本的 Microsoft.Web.WebView2 SDK 1.0.3537.50，校验包的 SHA-256 和所用 DLL 的签名。生成的应用本身没有代码签名。

## 目录

| 文件 | 用途 |
| --- | --- |
| `src/Program.cs` | 单实例入口、嵌入资源、原子写入、历史快照与备份 |
| `src/Desktop.cs` | 桌面窗口、WebView2 内容加载、托盘、导入和导出 |
| `src/Reminders.cs` | 本机提醒队列、弹窗操作和延迟提醒 |
| `src/model.js` | 本地日历日期、重复规则、打卡、任务进度、快速输入和校验 |
| `src/views.js` | 今日、日历、项目、习惯、回顾和专注视图 |
| `src/editors.js` | 编辑弹窗、搜索、设置、教程与备份预览 |
| `src/app.js` | 用户操作、保存和桌面通信 |
| `src/style.css` | 配色、排版、状态和窗口尺寸适配 |
| `src/logo.svg` | 生成 Windows 多尺寸图标的矢量源文件 |
| `assets/` | 首页插画及完整生成提示词 |
| `README.md` 与 `images/` | 用户指南正文和实际界面截图 |
| `build.cjs` | 合并本地资源、生成图标和内置 F1 教程 |
| `docs.cjs` | 将 README、插画和五张截图封装到离线 HTML |

应用在内存中提供内嵌页面，拦截其他资源请求。生产版 WebView2 通过消息把数据交给桌面程序落盘。`build/index.html` 的浏览器模式只用于界面测试，使用浏览器存储。正式使用请启动 EXE。

教程正文从 `README.md` 的二级标题生成。修改用户说明后请重新构建程序，并再次运行 `npm.cmd run docs`。修改数据结构时请同时处理版本迁移、旧备份校验和恢复路径。

## 验证

```powershell
npm.cmd test
npm.cmd run docs
node tests\docs.cjs
.\build.ps1 -QA
.\tests\desktop.ps1 -Run smoke01
.\tests\desktop.ps1 -Run smoke01 -Mode restart
```

桌面测试的第一次启动和重启共用同一个 `-Run` 名称。下一轮从空数据开始时，请换一个名称，如 `smoke02`。这些测试在 `build\qa-profile` 下使用独立数据目录，隐藏测试窗口和托盘图标，关闭提示音。发布用的 `DayIsle.exe` 不包含测试入口。

- `model.test.cjs` 覆盖月末、闰年、取消单次重复、打卡连续性、跨午夜提醒、快速输入和备份校验。
- `ui.cjs` 覆盖新增、编辑、删除、撤销、搜索、拖动、计时、导入和导出。
- `layout.cjs` 检查 7 种窗口尺寸下的布局和图标，并对常见界面运行 axe 自动化检查。它不能代替所有人工无障碍验证。
- `calendar-boundary.cjs` 模拟跨年，检查零点刷新、逾期、计时归属和长文本。
- `DesktopTests.cs` 在真实 WebView2 和 WinForms 中检查本机保存、上一版回退、托盘、提醒排队、推迟、完成与重启。推迟测试先校验完整十分钟的时间戳，再将独立测试记录的到期时间提早，用于快速验证第二次弹窗。
- `docs.cjs` 的测试检查 Markdown 图片、图文版离线资源、章节跳转、图片放大与窄屏排版。

## 数据与许可

打包源码时不需要包含 `node_modules`、`vendor`、`build` 或任何真实用户数据。请勿在正式的数据目录中进行破坏性测试。第三方资源说明见 `THIRD_PARTY_NOTICES.txt`，程序内也可从「设置 → 第三方许可」查看。
