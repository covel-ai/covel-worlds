# 参与贡献

将世界发布在自己的公开 GitHub 仓库，在 About 设置的 Topics 中添加 **`covel-world` 或 `covel-worlds`**。任意一个即可被自动发现，无需提交登记 PR 或 JSON 条目。同仓可以包含多个世界目录。

每个世界需要有效的 `world.json` 以及它引用的同级本地文件（如 `world.<lang>.md`、`lore.<lang>.json`、`plot.<lang>.json`、`items.<lang>.json`、可选封面/角色图与成对的 `theme.json` + `theme.css`）。在 `world.json` 中提供多语言 `title` 与 `summary`、SemVer `version`、`covel` 兼容范围（如 `">=0.1.0-0"`）、`license`，以及 `extends` 或 `main` + `plugins`。世界 ID 默认取自目录名。示例见 `worlds/`。媒体和第三方内容请注明各自许可；官方身份只由目录配置中的仓库名单决定。

核心玩法可以放在世界根目录的 `plugin.json` 和 `index.ts` 中。支持随包多插件的客户端还会读取 `plugins/<目录名>/`。各插件要有自己的 ID、翻译与入口，子目录不要再带另一个世界。请在包内 README 说明玩法、可选下载和限制。不要提交密钥、个人存档或未经证实的宣传性结论。

纯数据包可在 Covel 目录运行 `node cli/pack.ts check <世界目录> --packs <父目录> --games :memory:`。若有代码，请改用临时存档文件，审查后逐个运行 `node cli/pack.ts trust <id>`，并在校验时使用相同的 `--packs` 和 `--games` 参数。对本仓库内已审查的示例可运行 `COVEL_DIR=/path/to/covel npm run check:covel`，仅在本次测试的临时档案中授权。

目录收录不代表安全或兼容认证。参见[发布说明](docs/publishing.md)。

采集每六小时触发；大型目录的断点续跑和 GitHub 搜索索引可能需要更久。资料错误的条目显示为待完善并记录诊断；移除两个标签即可退出，归档仓库默认隐藏。错误条目或内容问题可通过 [GitHub Issues](https://github.com/covel-ai/covel-worlds/issues) 反馈。

修改目录自身时使用 Node 26，运行 `npm ci`、`npm run generate`、`npm test` 和 `npm run build`。共用的采集、UI 和服务源码在 [covel-catalog](https://github.com/covel-ai/covel-catalog) 的公共 kit 维护；这里固定 commit 同步，不能独立修改 vendor 副本。参见[目录运维说明](docs/catalog.md)。
