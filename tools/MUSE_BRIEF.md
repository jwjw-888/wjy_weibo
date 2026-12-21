# 给 Muse：吴谨言微博备份规则（完整版）

## 零、范围
- 网站：吴谨言（uid 1278603180）微博备份，仓库 jwjw-888/wjy_weibo。
- 只有用户说「更新」或「备份」才动网站。
- 不要碰其他网站（戏份盘点、刀笔娘子、凤不栖等）。
- IG 备份是另一套流程（tools/ig_build.py），不混进微博备份。
- 2010 到 2024 年 6 月的微博已经从「吴谨言的微博书」备份完成（tools/book_imgs.json），不要重抓。
- 完整规则在 tools/NOTES.md，有冲突以 NOTES 为准；本文件是摘要。

## 一、数据文件
- public/data/posts.json：顶层 {user, fetchedAt, posts, avatar}。
- public/data/comments.json：每篇 {scanned, top[], author[], celeb[]}。
- public/data/links.json：t.cn 短链接的标题。
- public/data/emoji.json：表情名 → 图片文件。
- public/data/en.json：英文版（由 tools/en/build.py 产生，不要手改）。
- public/data/all.json、head.json：由 tools/bundle.py 产生，每次改 data 后都要跑。
- tools/en/names.json：粉丝中文名的英文显示名（拼音产生）。
- tools/celebs.json：艺人与公众人物的 uid。
- tools/picks.json：人工挑好的留言 id，格式 {贴文id: [评论id, ...]}。
- tools/follows.json、tools/follow_log.json、tools/stats.json：见第十一节。
- 时间在 JSON 里存 UTC（ISO，例如 2024-10-18T16:07:56.000Z），网页用北京时间显示。

## 二、帖子字段与 id
- 她自己的微博：id 为 bk-<mid>，url 为 https://weibo.com/1278603180/<bid>。
- 盐圈大管家（uid 7929899092）转载的她的微博：id 为 hy-<mid>（观察到的现有惯例），via.url 指向盐圈那条网址。
- 转发他人微博：用 rt 字段（rt.user、rt.userEn、rt.url、rt.time、rt.text、rt.pics）。不要另外加 repost 标记。
- 每张图的 src 是 img/<文件名>，orig 是微博原图网址，thumb 是缩图。
- 头像：帖子的 avatar 字段是 avatars/<文件名>.jpg（抓取当时她的头像）。
- 共创微博：加 coop 字段（共创者名字与头像），来源是微博的 cooperate_info。
- 超话帖（她在吴谨言超话发的）：加 ch: "吴谨言超话"、source: "吴谨言超话"，网页只在「超话空降」分类显示。
- 用户指定的标记：essay: true（中长文感想）、fan + cmtOn（超话里她留在粉丝帖下的评论）。

## 三、抓取
1. 按时间顺序抓她的微博。每条记：微博网址、发布时间（北京时间）、正文、图片、视频、转发原帖（作者、网址、时间、正文、图片）。
2. 转发自 @新华社、@人民日报、@央视新闻、@中国电影报道 的不备份。她与这些账号的共创微博（显示为她本人发布）要保留。
3. 盐圈大管家的转载：大管家的时间是转载时间，判断是否超过半年、是否同一篇，要用正文里的原始时间（照正文抄录，不换算），再比对正文内容。
4. 每次「更新」都检查盐圈大管家（uid 7929899092）有没有新的「小吴老师的半年可见」。
5. 每次「更新」检查她有没有新的超话空降（见第八节）。
6. 每次「更新」检查她有没有新增关注（见第十一节）。
7. 不确定的（时间对不上、同日有两篇、正文不清楚）先列出来问用户，不要自己猜。

## 四、图片
- 帖图缩图：public/thumbs/img/，宽 600，等比例缩放（现有例子 600×450、600×900）。
- 评论图：public/thumbs/cmt/<pid>.jpg，现有规格 288×288。
- 头像（粉丝留言）：public/avatars/u/<pid>.jpg，120×120。
- 缩图要存进 git，原图存 R2（见第九节）。
- comments.json 的 pics 里只写 pid，不要加 .jpg（页面会自己加）。
- 替换图片的特殊标记（只在用户指定时用）：
  - 只换缩图：pics 项设 nolink: true、r2: false。
  - 连原图也换：设 custom: true，缩图放 thumbs/<key>，原图 PUT 到 /staging/N 后 POST /r2-promote?slot=N&key=<key> 存进 R2。
  - 显示成全黑但保留资料：pics 项加 hide: true；再加 hideImg 可改显示指定图片。
  - 整篇显示黑图：贴文加 blank: true；指定图片用 blankImg。

## 五、网页路径
- 网页里的所有路径都用相对路径，不要以 / 开头（GitHub Pages 才能正常显示）。
- 网址有两个：Cloudflare（wjy-weibo.jwjw888.workers.dev）和 GitHub Pages（jwjw-888.github.io/wjy_weibo），推到 main 后两边都会更新。

## 六、留言抓取
1. 浏览器抓 /ajax/statuses/buildComments（flow=0），约 5 页、100 则。每则要带：id、uid、昵称、avatar_hd、verified、verified_type、created_at、text_raw、like_counts、pic_num、source（IP 属地）。
2. 子评论里吴谨言的回复要同样抓下来（同样字段）。她的回复常藏在楼中楼里，要对 total_number 大于预览数的每一楼，用 buildComments?fetch_level=1&id=<楼id> 翻完找 uid 1278603180。
3. 带图的留言：图片编号 pid 用 m.weibo.cn 的 /comments/hotflow（pic.pid）取得，存成 {评论id: pid} 的 json，之后用 --cpics 传给选留言的脚本。
4. 手机 App 的热评区有时比网页多，有的留言只在 App 看得到。用户指定的留言要存成手动条目（id 用 manual- 开头），选留言的脚本会保留。
5. 每则留言的 region（IP 属地）去掉「来自 」后存起来。

## 七、留言挑选
1. 每篇收 5 位不同粉丝的留言，按内容挑，不看点赞数。优先：有趣有梗、好笑、真心祝福、诚恳、认真提建议。五则不要都是同一类。
2. 同一人每篇最多 1 则，全站每人最多 5 则。
3. 「71t小秦不开心就吃饭」（uid 5562007520）全站只保留少数（目前 2 则），尽量不选。Youik52e-是卿卿还是亲亲（uid 7372822197）、vollim（uid 7530399806）各最多 3 则。
4. 优先挑选的粉丝（仍要符合内容标准）：某的七姐、bucciarati927、别演了拉到了、你吃过杏仁豆腐吗、纽雯、给你点儿甜头1、严厉厉养成日记、绝世小盐Y、紫沫纤云、嗑盐飞升、流非花、123小婷姐、浣熊要卿卿要抱抱、夏天味的橙子y。
5. 排除：
   - 封杀名单（uid）：7036596512、7492962323、6664185690、7890389247、7219895881、7556898955、5867796382、6582011218、7440139822、6375609645、7421237358、5663774992、7416177919。
   - 内容或昵称含「魏哲鸣」「萧玦」「萧块」的。
   - 「宣传委员」跟风梗（不管点赞多高）。例外：三瓣橘子_-（uid 7444234734）「宣传委员小吴上线」保留。抓取时也要标出这类留言，方便排除。
   - 官方/机构蓝 V（verified_type 1~7）和明星本人。黄 V 个人认证的粉丝要收。
   - 吴谨言本人、只有客套话、刷屏、超话打榜、负面找茬。
6. 例外：吴谨言回复过的留言不受以上限制，全部放在「她有回复」。同一条留言不要同时出现在粉丝区和「她有回复」区（例：「不好惹的暴脾气w」曾重复，已删除粉丝区那则）。
7. 已挑好的粉丝留言，以后更新不换人，只更新点赞数。只有用户下指令要换时才加 --repick。要换掉某人时，用 tools/refill.py 移除该 uid，按点赞顺延补上。
8. perounce7 的留言暂时不抓（用户 2026-11-30 定）。计数见 NOTES.md「暂时不抓的留言者」。
9. 挑选流程：
   - 先用 `python3 tools/pick_comments.py <抓到的评论json> [--cpics <pid json>] --candidates <输出>` 列候选，交给 Claude 逐则看，再挑 5 则。
   - 挑好的 id 写进 tools/picks.json，再执行 `python3 tools/pick_comments.py <评论json> --picks tools/picks.json [--cpics ...]` 产生 comments.json。
10. 留言要挂在对应贴文的 top（粉丝）、author（她有回复）、celeb（艺人）之下。

## 八、艺人与公众人物留言与超话
1. 艺人与公众人物（看 verified_reason：演员、歌手、导演、编剧、配音等；不含机构蓝 V、博主、超话主持人）的留言全部备份，放在「艺人与公众人物留言」区（底色 #A9D1D1）。名单在 tools/celebs.json，选留言的脚本会自动放进 celeb。新的黄 V 留言者，用 /ajax/profile/info?uid= 看认证说明，是艺人就加进名单。
2. 用户指定：马晓静BFA 的留言「谢谢我宝贝」（2026-11-25）放进艺人区；她的回复下只保留「不好惹的暴脾气w」（uid 6608115901）那一则。卞秀刚（SUS304）不保留。
3. 艺人区与「她有回复」不重复：她回复过的艺人留言只放在「她有回复」，不在艺人区重复。
4. 超话：
   - 吴谨言超话 containerid 为 10080843a708b3df484edae87598442445b5b7。
   - 找她的超话帖：weibo.com /ajax/statuses/searchProfile?uid=1278603180&q=吴谨言超话&page=N（只找得到约半年内的）。
   - 2026-11-25 用户定：说「备份/更新微博」时，若没特别强调，不用去超话搜她留在粉丝帖下的留言，只做快速检查（landing、searchProfile）看她有没有自己在超话发帖。用户明确要求时才逐篇扫。
   - 她留在粉丝帖下的评论：照超话原样，主体是粉丝的帖（posts.json 加 fan: {user, avatar}、cmtOn: true，avatar 存 avatars/u/），她的评论放 comments.json 的 author（isAuthorComment），预设不展开。
   - 找某天的留言：m.weibo.cn /api/container/getIndex?containerid=<超话id>_-_sort_time&since_id=<mid>，可以直接跳到某个时间点往前翻。mid 约每秒增加 4.19e6。不要用 s.weibo.com 搜索（会漏很多）。
   - s.weibo.com 按小时搜时，每次请求间隔 ≥1.5 秒，否则会被挡（418）。

## 九、原图存进 R2
1. 每张图的原图都要存在 R2 bucket `jwjw`，路径与 src 相同（例如 img/xxx.jpg），「查看原图」才能连到 R2。
2. 方法一：worker 的 `POST /r2-archive/<路径>`，从微博图床抓原图存进 R2，只接受 posts.json 里已有的图片。存好后把该图的 r2: false 拿掉。
3. 方法二：tools/archive_originals.py，需要环境变量 R2_ENDPOINT_URL、R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY、R2_BUCKET_NAME。已存在的会跳过，结果写入 tools/archive_report.json。先用 --dry-run 看数量。
4. 原图不放进 GitHub，仓库只放缩图（public/thumbs/）。

## 十、视频与 Live 图
1. 存放原则（2026-12-21 用户定）：
   - 网站上能播放或显示的压缩版（缩图、压缩版影片、mp4）存在 GitHub（public/thumbs/、public/live/、public/video/）。
   - 只有「查看原图／查看原始影片」连到的原始档案才存 R2（原图、Live 原始 .mov）。
   - 普通影片预设不下载，只保存播放网址（video.watch），点封面去看原片。只有用户指定要站内播放时才下载压缩版，存到 public/video/<pid>.mp4，posts.json 的 vsrc 用相对路径 video/<pid>.mp4。
   - R4xZ0jy4W 第 4 格的影片已存 GitHub（public/video/R4xZ0jy4W.mp4，vsrc 为相对路径 video/R4xZ0jy4W.mp4）；R2 那份 /r2-video/R4xZ0jy4W.mp4 保留不删，作为「查看原始影片」的原始档（posts.json 的 vorig 指向它），worker 的 /r2-video 路由保留。
   - 她自己的视频微博：video.watch 指向她微博的播放网址。
   - 盐圈大管家转载的视频：封面连到盐圈那条微博（via.url）。
   - 若盐圈转载的是网站上已有的她的视频微博（同一天、同内容），不另外新增，而是把盐圈网址加到原贴的 video.watch。
   - 播放网址几小时后会过期，要在抓取当天记下。
2. Live 图（pic_infos 里 type 为 livephoto）要下载存进 R2（live/<fid>.mov），再用 ffmpeg 转成 public/live/<fid>.mp4（短边 720、H.264 CRF25、faststart），posts.json 对应图片加 live 字段。下载要在能连上微博的环境做。
3. 微博图床的备用原图：盐圈备份的贴文，备用原图是盐圈那份图。若同日同内容，把盐圈对应图的 sinaimg 网址写进该图的 alt（按画面比对，不照顺序）。

## 十一、关注与统计
1. 她的关注名单：tools/follows.json（uid、昵称、认证说明，total 为总数）。每次更新检查 /ajax/friendships/friends?page=N&uid=1278603180（每页 20，到第 10 页），与 follows.json 比对：
   - 名单里没有的 uid 是新增关注，回报昵称、认证说明、排在第几位。
   - total 变少、或名单前段的人不见了，是可能取消关注，也要提醒。被挤出前 200 名不算取消。
   - 新关注的账号在 follows.json 加 found（发现日）和 since（上次检查日）；在 tools/follow_log.json 记一笔（日期、类型 follow/unfollow、谁）。
   - 比对完更新 follows.json。
2. tools/stats.json：每次更新记一笔（日期、followers、following、following_list_total、posts），来自 /ajax/profile/info?uid=1278603180。回报时说粉丝数增减多少。
3. 每天晚上 8:48（台北）有排程任务自动检查关注（需用户电脑开着 Claude 桌面版）。

## 十二、英文版（必做）
1. 每次备份新贴文、转发引用、新留言，都要同时补英文翻译。
2. 流程：仓库根目录执行 `python3 tools/en/extract.py`（产生 src-00.json）→ 译文写成 en-00.json（key 相同）→ 到 tools/en 执行 `python3 merge.py` → 回根目录执行 `python3 tools/en/build.py`，要看到 `missing 0`。之后删掉 en-*.json、src-*.json，只提交 tools/en/tr.json 与 public/data/en.json。
3. 粉丝的中文名要有英文显示名（tools/en/names.json，拼音产生，例如 Sept_久玥 → Sept Jiu Yue）。陈鑫海Ocean 的英文名是 Chen Xinhai Ocean（没有括号）。新粉丝的中文名要加进 names.json。
4. 剧名只用查得到的官方英文名（见 tools/en/glossary.md），查不到保留中文。官方账号写成「XXXX Official」。
5. 「XX姐」译成 Sis XX。翻译要通顺自然，不要加原文没有的内容。
6. 不确定的专有名词（剧名、角色、官署、昵称、粉丝用语）先列出来问用户，不要音译。
7. 「角色感言」：中长文感想（杀青感想、收官感言、播剧期间对角色的感想）标记 essay: true，不确定的先问用户。

## 十三、网页与链接
1. 「原微博」链接只显示在发布未满半年（183 天）的微博，网页自动计算。
2. 超过半年、盐圈大管家备份过的，在 posts.json 设 backup = 大管家网址，显示「大管家备份 ↗」。
3. 文中 t.cn 短链接不显示网址，显示 links.json 里的标题（来源是微博的 url_struct）。查不到标题的显示「网页链接」。新链接要同时补标题。
4. 大管家 2026-12-08 的名单（39 条）目前与站上链接一致，之后的新增要按同样方式对照。

## 十四、收尾
1. 每次修改 public/data 下的 JSON 后执行 `python3 tools/bundle.py`。
2. posts.json 的 fetchedAt 改成这次备份的时间（UTC），网站顶部「最近备份」才会更新。bundle 会自动更新微博数、超话数、图片数、日期范围。
3. 若改了 index.html 或 sw.js，递增 index.html 的 site-build 号；sw.js 的 CACHE 也要递增，否则手机会看到旧版。
4. 提交并推送到 main。推送前先 `git pull --rebase`（排程任务可能也会推送）。
5. 连续快速推送会互相取消 Pages 部署，确认最后一次部署 success。
6. 回报：新增几篇、更新哪几篇链接、新关注、粉丝数变化、需要用户决定的事项。
