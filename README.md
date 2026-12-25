<h1 align="center">雪松小屋 · Our Little Christmas</h1>

<p align="center"><b>在浏览器里走进一间雪夜小屋。点亮湖心的圣诞树，拆一份礼物，放一场魔法烟花。</b></p>

<h3 align="center">
  <a href="https://loseheart58.github.io/ChristmasCabin-Play/">▶ 打开就能玩</a>　·　<a href="https://github.com/Loseheart58/ChristmasCabin-Play/issues/new?template=feedback.yml">玩过说说感受</a>
</h3>

<p align="center">不用下载，不用注册，电脑和手机都行。第一次打开要下载约 20 MB，建议连 Wi-Fi，戴上耳机。</p>

[![湖心的圣诞树、雪山与亮着灯的小屋](docs/title.jpg)](https://loseheart58.github.io/ChristmasCabin-Play/)

画面全部由浏览器实时渲染，下面都是游戏内截图。

| 小屋门前 | 壁炉旁 | 麋鹿与魔法烟花 |
| :---: | :---: | :---: |
| ![门廊](docs/porch.jpg) | ![屋内](docs/room.jpg) | ![烟花](docs/magic.jpg) |

## 第一次来，这样逛

1. **走到湖边**，靠近圣诞树，换一种灯光，再挂一颗写着心愿的彩球。
2. **靠近发光的麋鹿**，请它们飞上夜空绕树一圈。
3. **放一次魔法**，看烟花在湖面上的倒影。
4. **推门进屋**，点燃壁炉，拆开树下的礼物，找张沙发坐下。

走近东西时屏幕上会出现提示，电脑按 E，手机点一下。左上角的“心愿单”会带你逛完剩下的地方，全部完成后有一场收尾。

## 说说感受

喜欢哪里、哪里不顺、还想在小屋里做什么，都欢迎[写下来](https://github.com/Loseheart58/ChristmasCabin-Play/issues/new?template=feedback.yml)，写一句也可以。需要 GitHub 账号，内容所有人都能看到。也可以到[已有的点评](https://github.com/Loseheart58/ChristmasCabin-Play/issues)下面回复。

遇到卡顿时，把「设置」里显示的帧率那行字一起发来，会很有帮助。

## 和好友一起玩

在线试玩是单人的，进度只存在你自己的浏览器里。想 2 到 4 人联机，需要其中一位在电脑上运行小屋服务。装好 [Node.js](https://nodejs.org/) 18 以上版本，不需要 `npm install`。

```sh
git clone https://github.com/Loseheart58/ChristmasCabin-Play.git
cd ChristmasCabin-Play
node server/preview.cjs --open
```

- Windows 双击 [Start-Windows.cmd](Start-Windows.cmd)，macOS 双击 [Start-Mac.command](Start-Mac.command)。
- 和同一网络的朋友一起玩：`node server/preview.cjs --lan`，终端会打印朋友要打开的网址。进入后点「好友」开一间小屋，把邀请码发给他们，有人敲门时由房主开门。
- 默认固定使用 8744 端口。换了端口、换了浏览器或清了数据，房主用终端里打印的“房主找回身份”链接即可回到原来的小屋。这条链接等于房主钥匙，不要转发。
- 只把 `client/` 当静态网页托管也能玩，此时是单人模式，进度存在本机浏览器里。

需要支持 WebGL 2 的浏览器：Chrome、Edge、Firefox 近两年的版本，或 Safari 15 以上。画质默认自动：目标是核显也能稳定在 60 帧左右，余下的性能用来提高清晰度；高刷新率屏幕可以在设置里改成“高帧率”。「设置」里的精致、均衡、流畅决定画质最高升到哪里，那里还能看到当前帧率、每帧耗时和正在用的显卡。

## 玩什么

- **装扮圣诞树**：六种灯色、四种闪烁节奏，挂上写着心愿的彩球，走近能看见是谁写的。
- **布置小屋**：十二种装饰，屋里屋外都能摆，茶几和壁炉台会自动吸附，可旋转、收起。
- **礼物和信**：包一份礼物放到树下，写一封信投进红邮筒。联机时可以只给某一位朋友。
- **星光麋鹿**：走近湖面上的麋鹿按 E，它们会飞上夜空绕树一圈，身后拖着残影、光带和星尘。联机时好友也能看到。
- **照片绕树**：拍一张，或从电脑、手机里选一张挂上圣诞树，它会绕着树慢慢转。点照片看大图，还能送爱心。单机时照片只存在本机浏览器；联机时存在房主电脑上，只有小屋成员能看到。
- **和好友一起**：走近好友按 E，可以击掌、拥抱、牵手散步，或一起托起一盏写着心愿的孔明灯。按 F 打雪仗。
- **魔法**：四种夜空烟花，暖心魔法还能点燃壁炉，极光魔法会让天空亮起来。
- **今晚的心愿单**：七个小目标，包括找到散落的七颗星屑，全部完成有一场收尾。
- **还有**：八位照片级写实的男女角色、五种发色、八种外套配色、五种头饰、照镜子换装、真人动作捕捉的舞蹈与手势、篝火边会陪你跳舞的两位旅人、沙发烤火、四首实时合成的乐曲、文字聊天和语音。

| 操作 | 电脑 | 手机 |
| --- | --- | --- |
| 走动 | WASD 或方向键，Shift 小跑，空格跳 | 左侧摇杆，推到底小跑 |
| 转镜头 | 按住鼠标拖动，滚轮调远近 | 右侧滑动，双指缩放 |
| 互动 | E，或点屏幕上的提示 | 点提示 |
| 魔法 / 雪球 / 布置 / 拍照 / 隐藏界面 | M / F / B / P / H | 按钮与底栏 |

语音需要 https 或本机地址，局域网 http 网址下浏览器不开放麦克风，可以用文字聊天。

## 项目结构

| 位置 | 用途 |
| --- | --- |
| [client/src/](client/src/) | `main` 组装与玩法，`engine` 渲染与后期，`land` 天空雪原冰湖松林，`tree` 粒子圣诞树，`cabin` 小屋，`avatar` 角色，`items` 装饰与礼物，`fx` 粒子，`player` 移动与镜头，`audio` 音乐音效，`net` 联机与语音，`ui` 界面 |
| [client/vendor/](client/vendor/) | 打包好的 Three.js r188 |
| [server/](server/) | 零依赖 Node.js 服务：静态托管、REST 接口、WebSocket、原子持久化与权限过滤 |

Three.js 使用 [MIT 许可证](client/LICENSE)，标题字体“站酷小薇”使用 [SIL OFL](client/fonts/OFL.txt)，家具模型与木石材质来自 Poly Haven（CC0），清单见 [摆件](client/models/props_LICENSE.txt) 和 [贴图](client/textures/LICENSE.txt)。人物和动作来自 Microsoft Rocketbox（MIT），见 [人物授权说明](client/models/people_LICENSE.txt)；雪、树皮、布料和天空的来源见 [贴图授权说明](client/textures/LICENSE.txt)，均为 CC0。

## 使用范围

欢迎游玩、阅读代码和点评。这个仓库不接受外部的代码修改，也没有授予开源许可：本项目自己的代码、场景和截图保留所有权利，请不要修改后重新发布。第三方素材和 Three.js 按上面各自的许可证使用。
