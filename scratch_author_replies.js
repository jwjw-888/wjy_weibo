(async function exportAuthorReplies() {
  const mid = "5341308548022939";
  const uid = "1278603180";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const toUtcIso = (s) => { const dt = new Date(s); return isNaN(dt.getTime()) ? null : dt.toISOString(); };
  const clean = (html) => {
    if (!html) return "";
    let s = html.replace(/<br\s*\/?>/gi, "\n").replace(/<img[^>]+alt="([^"]+)"[^>]*>/gi, "$1");
    const div = document.createElement("div"); div.innerHTML = s; return div.textContent.trim();
  };
  const rec = (c) => {
    const av = c.user ? (c.user.avatar_hd || c.user.profile_image_url || "") : "";
    return {
      id: String(c.id),
      user: c.user ? c.user.screen_name : "",
      uid: c.user ? String(c.user.id) : "",
      avatar: av ? av.split("/").pop().split("?")[0].replace(/\.[^.]+$/, "") : null,
      time: toUtcIso(c.created_at),
      text: clean(c.text),
      likes: c.like_count || 0,
      pics: c.pic && c.pic.large ? [c.pic.large.url.split("/").pop()] : [],
      region: c.source ? c.source.replace("来自", "").trim() : null,
    };
  };
  const out = [];
  let maxId = 0, maxIdType = 0;
  for (let page = 0; page < 10; page++) {
    const cj = await (await fetch(`https://m.weibo.cn/comments/hotflow?id=${mid}&mid=${mid}&max_id=${maxId}&max_id_type=${maxIdType}`)).json();
    if (cj.ok !== 1 || !cj.data) break;
    for (const c of cj.data.data || []) {
      const subs = (c.comments || []).filter((s) => s.user && String(s.user.id) === uid);
      for (const s of subs) out.push({ comment: rec(c), replies: [rec(s)], isAuthorComment: false });
    }
    if (!cj.data.max_id) break;
    maxId = cj.data.max_id; maxIdType = cj.data.max_id_type ?? 0;
    await sleep(800);
  }
  const txt = JSON.stringify({ RhkCGxF8f: { author: out } }, null, 2);
  console.log(txt);
  try { await navigator.clipboard.writeText(txt); alert(`✅ 找到 ${out.length} 组她的回复，已复制到剪贴板`); }
  catch (e) { console.log("请复制上方 Console 输出"); }
})();
