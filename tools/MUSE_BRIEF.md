# 给 Muse：吴谨言微博备份规则

目标：吴谨言（uid 1278603180）微博备份网站，仓库 jwjw-888/wjy_weibo。只有用户说「更新」或「备份」才动网站。完整规则见 tools/NOTES.md。

## 一、抓取
1. 按时间顺序抓她的微博，每条记：微博网址、发布时间（北京时间）、正文、图片、视频、转发原帖（原帖作者、网址、时间、正文、图片）。
2. 转发自 @新华社、@人民日报、@央视新闻、@中国电影报道 的不备份；与她的共创微博（显示为她本人发布）要保留。
3. 她在吴谨言超话发的帖子单独列出，标 ch。
4. 记下每条的头像（抓取当时的 avatar）。头像换过就存新文件，旧帖保留旧头像。
5. 每次「更新」都检查盐圈大管家（uid 7929899092）有没有新的「小吴老师的半年可见」。大管家的时间是转载时间，网站判断要用正文里的原始时间，照正文抄录，不换算。
6. 检查她的新关注（/ajax/friendships/friends，每页 20，到第 10 页），与 tools/follows.json 比对，有新增就告诉用户。

## 二、留言
1. 每篇收 5 位不同粉丝的留言，按内容挑，不看点赞数。优先：有趣有梗、好笑、真心祝福、诚恳、认真提建议。不要五则都同一类。
2. 同一人每篇最多 1 则，全站每人最多 5 则。「71t小秦不开心就吃饭」全站只保留少数（目前 2 则），尽量不选。Youik52e-是卿卿还是亲亲、vollim 各最多 3 则。
3. 排除：
   - 封杀名单（uid）：见 tools/NOTES.md「不备份留言的用户」；内容或昵称含「魏哲鸣」「萧玦」「萧块」的也不备份。
   - 「宣传委员」跟风梗，不管点赞多高。例外：三瓣橘子_-（uid 7444234734）「宣传委员小吴上线」保留。
   - 官方/机构蓝 V（verified_type 1~7）和明星本人（明星放艺人区）。黄 V 个人认证的粉丝要收。
   - 吴谨言本人、只有客套话、刷屏、超话打榜、负面找茬。
4. 例外：吴谨言回复过的留言不受以上限制，全部放在「她有回复」。
5. 艺人与公众人物（看 verified_reason：演员、歌手、导演、编剧、配音等；不含机构蓝 V、博主、超话主持人）的留言全部放在「艺人与公众人物留言」区，名单在 tools/celebs.json。
6. 每则留言记：id、uid、昵称、avatar_hd、verified、created_at、text_raw、like_counts、pic_num、source（IP 属地，存为 region，去掉「来自 」）。没有头像网址的留言不能上线。
7. 已挑好的粉丝留言，以后更新不换人，只更新点赞数。
8. perounce7 的留言暂时不抓（用户 2026-11-30 定，计数见 NOTES.md）。
9. 优先挑选的粉丝（仍要符合内容标准）：某的七姐、bucciarati927、别演了拉到了、你吃过杏仁豆腐吗、纽雯、给你点儿甜头1、严厉厉养成日记、绝世小盐Y、紫沫纤云、嗑盐飞升、流非花、123小婷姐、浣熊要卿卿要抱抱、夏天味的橙子y。

## 三之零、图片原图存进 R2
1. 每张图都要有原图存在 R2 bucket `jwjw`，路径与 posts.json 的 src 相同（例如 img/xxx.jpg），网站的「查看原图」才能连到 R2。
2. 方法一（网站自带）：worker 的 `POST /r2-archive/<路径>`（例如 /r2-archive/img/xxx.jpg），会从微博图床抓原图存进 R2。只接受 posts.json 里已有的图片。存好后，把该图的 `r2: false` 拿掉。
3. 方法二（仓库脚本）：tools/archive_originals.py，需要环境变量 R2_ENDPOINT_URL、R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY、R2_BUCKET_NAME。已存在的会跳过，结果写入 tools/archive_report.json。可用 --dry-run 先看数量。
4. 不要把原图放进 GitHub 仓库，只放缩图（public/thumbs/）。
5. 没有原图网址的（用户手动换的缩图）跳过，按「用户上传的替换图片」的规则处理。

## 三、显示与链接
1. 「原微博」只显示半年内的微博（网页自动计算）。超过半年、盐圈大管家备份过的，在 posts.json 设 `backup` = 大管家网址，显示「大管家备份 ↗」。
2. 同日同内容的盐圈转载，每张图的 alt 写盐圈对应图的 sinaimg 网址。图片顺序可能不同，要按画面比对，不能照顺序。
3. 视频（普通影片）不下载，不存 R2。网站只保存视频的播放网址（video.watch），点封面去看原片：
   - 她自己的视频微博：video.watch = 她微博的播放网址。
   - 盐圈大管家转载的视频：封面连到盐圈那条微博（via.url），点了就能去看影片。
   - 若盐圈转载的是网站上已有的她的视频微博（同一天、同内容），不另外新增，而是把盐圈网址加到原贴的 video.watch。
   - 播放网址几小时后会过期，所以要在抓取当天记下，不要存成长期使用的网址。
   - 例外：Live 图（pic_infos 里 type 为 livephoto）要下载存进 R2（live/<fid>.mov），再用 ffmpeg 转成 public/live/<fid>.mp4，posts.json 对应图片加 "live" 字段。Live 图的下载要在能连上微博的环境做，沙盒连不上。
4. 文中 t.cn 短链接显示 links.json 里的标题，查不到显示「网页链接」。
5. 杀青、收官等中长文感想，标记 essay: true；不确定的先问用户。

## 四、英文版（必做）
1. 新帖、转发引用、新留言都要翻成英文。流程：仓库根目录执行 `python3 tools/en/extract.py` → 译文写入 en-00.json → 到 tools/en 执行 `python3 merge.py` → 回根目录执行 `python3 tools/en/build.py`，要看到 `missing 0`。之后删掉 en-*.json、src-*.json，只提交 tools/en/tr.json 与 public/data/en.json。
2. 剧名只用查得到的官方英文名（见 tools/en/glossary.md），查不到保留中文。官方账号写成「XXXX Official」。
3. 不确定的专有名词先问用户，不要音译。

## 五、收尾
1. 每次修改 public/data 下的 JSON 后执行 `python3 tools/bundle.py`。
2. posts.json 的 `fetchedAt` 改成这次备份的时间（UTC）。
3. 若改了 index.html 或 sw.js，递增 index.html 的 site-build 号（sw.js 的 CACHE 也要递增）。
4. 提交并推送到 main，确认 GitHub Pages 部署成功。
5. 回报：新增几篇、更新了哪几篇链接、新关注、粉丝数变化、需要用户决定的事项。
