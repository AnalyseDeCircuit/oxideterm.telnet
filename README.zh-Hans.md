# Telnet 客户端 — OxideTerm 插件

一个最简 Telnet 客户端插件，为 [OxideTerm](https://github.com/AnalyseDeCircuit/OxideTerm) 提供快速访问路由器、交换机和老旧设备的原生 Telnet 能力——无需外部 `telnet` 程序。

> [!WARNING]
> OxideTerm **v1.3.2 及以上版本**已经内置原生 Telnet 支持，无需再安装本插件。本仓库主要保留作为历史参考和插件示例。

## 功能

- **原生 Telnet 传输** — 使用 OxideTerm 内置的 Telnet 协议栈（RFC 854），零外部依赖
- **一键连接** — 输入主机、端口，回车即连
- **最近连接记录** — 自动保存历史，显示在线状态
- **可配置快速访问** — 通过插件设置自定义快捷按钮
- **登录提示检测** — 会话请求凭据时自动弹通知
- **11 种语言** — 简体中文、繁體中文、English、日本語、한국어、Français、Deutsch、Español、Italiano、Português (Brasil)、Tiếng Việt

## 系统要求

- 如果只是研究或测试本插件，需要 OxideTerm **v1.3.2** 或更高版本。正常使用 Telnet 时，OxideTerm v1.3.2+ 已经内置 Telnet 支持，不需要安装本插件。

## 安装

通过 OxideTerm 插件管理器安装，或手动安装：

```bash
mkdir -p ~/.oxideterm/plugins/com.oxideterm.telnet
cp -r . ~/.oxideterm/plugins/com.oxideterm.telnet/
```

然后在 **设置 → 插件** 中启用。

## 使用方法

1. 点击侧边栏的 **Cable** 图标，或按 `Cmd/Ctrl+K` → **Telnet: Quick Connect**
2. 输入主机地址和端口（默认 23）
3. 回车或点击 **连接**

快速访问目标可在 **插件设置** 中自定义。

## ⚠️ 免责声明 — 实验性软件

**本插件为实验性软件，仅供测试用途。** 本插件完全由 AI 语言模型（DeepSeek V4 Pro）编写。作者对其功能、安全性或对任何特定用途的适用性**不作任何明示或默示的保证**。

- **无担保。** 本软件按"现状"提供，不附带任何形式的担保。
- **不保证更新。** 无维护、更新或安全补丁的承诺。
- **不承担责任。** 作者对因使用本软件而产生的任何损害、数据丢失或法律后果概不负责。
- **使用者自行确保合规。** 您有责任确保使用本软件符合所有适用的当地、国家和国际法律法规。未经授权访问计算机系统在您所在的司法管辖区可能构成刑事犯罪。

使用本软件即表示您已阅读并理解本免责声明，并同意承担所有风险。

## 许可证

[GNU Affero General Public License v3.0](LICENSE)

代码由 DeepSeek V4 Pro 编写。
