# Covel 世界库

[Covel](https://github.com/ackness/covel)（`>=0.1.0-rc1`）的官方世界示例与自动采集的社区世界目录。

<!-- languages:start -->
[English](README.md) · **简体中文**
<!-- languages:end -->

## 安装

在 Covel 中打开 **设置 → 安装扩展包**，粘贴 `covel-ai/covel-worlds#worlds/windpost`（或输入在线目录 API `https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`），预览并确认安装；也可以通过命令行安装：

```sh
node cli/pack.ts install covel-ai/covel-worlds --subpath worlds/windpost
node cli/pack.ts list
```

也可以从目录 API（`--entry <id或key>`）安装，或直接导入根目录包含 `world.json` 的 ZIP 压缩包（`<world-id>.zip`）。世界包包含剧情、规则配置及可选主题/媒体；外部插件需要显式授权后才会在沙箱运行。详见[发布与更新](docs/publishing.md)。

## 世界目录

[浏览世界目录](https://worlds.covel.cc/) · [浏览插件目录](https://plugins.covel.cc/)

在公开仓库 About 区域的 Topics 中添加 **`covel-world` 或 `covel-worlds`**，即可自动发现；同时添加也只收录一次。采集器直接读取 `world.json` 与其引用的本地文件，支持同仓多个世界。每六小时、主分支更新或手动触发时采集。

缺少有效 `world.json` 元数据的仓库会标记为待完善；归档仓库可筛选。移除两个标签即可退出社区目录；公开性与黑名单规则始终生效。

> **以下三个世界和随包插件均为测试版，内容和玩法随时可能更改。**

| 世界 | 第一件要决定的事 | 还可以玩什么 |
| --- | --- | --- |
| [云炉峰 -demo](worlds/cloudforge/README.zh-CN.md) | 封山前只剩十天，先闭关、开炉，还是开门做生意？ | 往返五地，带领三位弟子与赤崖堂周旋，争取八种结局。 |
| [风暴邮路 -demo](worlds/windpost/README.zh-CN.md) | 五座云峰即将封航，选哪架飞机，先带哪几件邮件？ | 七件邮件、两趟顺风救援、四座外站插画和八种结局。 |
| [停电后七分钟 -demo](worlds/aircheck/README.zh-CN.md) | 两个频段只能保一个。下一分钟，要接谁的电话？ | 两套夜班、十八段来电、四种可重听的声音线索和九种结局。 |

三款游戏都有固定开场，无需模型，靠行动按钮就能通关。安装后，请到「设置 → 权限」逐个审查插件。Covel `0.1.0-rc1` 识别根插件，可以运行核心玩法。支持随包多插件的客户端还会为《风暴邮路》和《停电后七分钟》各识别三位助手。《云炉峰》只需根插件。插件库里的额外工具可以跳过，下载和运行分别确认。

旧版示例世界已从当前目录移除，使用旧存档的玩家请保留对应文件。

## 参与贡献

世界内容保留在作者自己的仓库，通过 Topics 自动加入，无需提交登记 PR。元数据要求见[贡献说明](CONTRIBUTING.zh-CN.md)。

使用 Node 26，运行 `npm ci` 安装依赖。`npm run generate` 从本地示例生成离线目录；`npm run collect` 查询 GitHub；`npm test` 检查公共模块和世界适配器；`COVEL_DIR=/path/to/covel npm run check:covel` 调用 Covel 的 `cli/pack.ts check` 校验所有示例；`npm run build` 构建网站。服务 API 配置、部署与公共代码升级见[目录运维说明](docs/catalog.md)。

运行 `COVEL_DIR=/path/to/covel npm run test:showcase`，可在隔离的临时配置中用演示模型和沙箱，沿玩家真正能选的行动走通《云炉峰》全部八个结局。

世界与插件目录共用同一套有版本的采集模块、UI 和服务协议。[共同规范](vendor/catalog-kit/SPEC.md) · [世界创作技能](.agents/skills/create-world/SKILL.md)。
