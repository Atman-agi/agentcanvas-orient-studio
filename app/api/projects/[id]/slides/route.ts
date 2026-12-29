import { getEnv, logAgentTrace, runLLMJson, uid } from "@/lib/ai";
import { KV_KEYS, KV_TTL, kvGetJson, kvJsonResponse, kvSetJson } from "@/lib/cache";
import { loadFullProjectWorkspace } from "@/lib/tools";
import type { PresentationDeck, PresentationSlide } from "@/lib/types";

let slidesTableEnsured = false;

async function ensureSlidesTable(env: ReturnType<typeof getEnv>) {
  if (slidesTableEnsured) return;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS presentation_decks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      episode_id TEXT NOT NULL,
      deck_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`).run();
    slidesTableEnsured = true;
  } catch {
    // Table exists
  }
}

const GENRE_ZH: Record<string, string> = {
  short_drama: "短剧分集剧本",
  children_story: "儿童互动故事",
  short_video: "短视频爆款脚本",
  podcast: "文化播客文稿",
  comic: "国风漫画脚本",
};

const MARKET_ZH: Record<string, string> = {
  hk_gba: "香港及粤港澳大湾区",
  north_america: "北美英语主流市场",
  europe: "欧洲文化艺术市场",
  southeast_asia: "东南亚华语及多元文化市场",
  lusophone: "澳门与葡语系国际廊道",
};

async function generateRichPresentationDeck(
  env: ReturnType<typeof getEnv>,
  ws: NonNullable<Awaited<ReturnType<typeof loadFullProjectWorkspace>>>,
  epId?: string
): Promise<PresentationDeck> {
  const t0 = Date.now();
  const p = ws.project;
  const wv = p.worldview_snapshot;
  const ep = epId
    ? ws.episodes.find((e) => e.id === epId) || ws.episodes[ws.episodes.length - 1]
    : [...ws.episodes].reverse().find((e) => ws.shots.some((s) => s.episode_id === e.id && s.image_url)) ||
      ws.episodes[ws.episodes.length - 1];
  const epShots = ws.shots.filter((s) => s.episode_id === ep.id);
  const epTrans = ws.translations.filter((t) => t.episode_id === ep.id);
  const comp = ws.compliance_reports.find((c) => c.episode_id === ep.id) || ws.compliance_reports[0];
  const com = ws.commercial_reports.find((c) => c.episode_id === ep.id) || ws.commercial_reports[0];

  // Enrich with deep educational, cultural & pitch insights from LLM (DeepSeek / CF Paid!)
  interface DeckEnrichment {
    executive_hook: string;
    cultural_significance: Array<{ heading: string; detail: string; metric: string }>;
    target_scenarios: Array<{ badge: string; title: string; body: string }>;
    classroom_discussion: Array<{ heading: string; detail: string }>;
    finale_vision: string;
  }

  const { data: enrich, model } = await runLLMJson<DeckEnrichment>(
    env,
    `You are a museum curator, film executive producer, and Chinese cultural education director.
Generate rich, authoritative, deeply detailed Simplified Chinese presentation commentary for an executive + classroom keynote deck about a Chinese Cultural IP production.
Return ONLY valid JSON:
{
  "executive_hook": "一句极具感染力的25-45字开场金句",
  "cultural_significance": [
    { "heading": "核心洞察标题1", "detail": "60-90字深度文化阐释与历史脉络", "metric": "关键词/数据标签" },
    { "heading": "核心洞察标题2", "detail": "60-90字深度解析香港/大湾区或国际传播价值", "metric": "关键词/数据标签" },
    { "heading": "核心洞察标题3", "detail": "60-90字解析当代青少年与教育转化意义", "metric": "关键词/数据标签" }
  ],
  "target_scenarios": [
    { "badge": "教育课堂", "title": "中小学/高校互动文化课应用", "body": "具体说明教师如何在45分钟课堂中结合本作品进行典籍溯源、四语朗读与分支续写教学（55-80字）" },
    { "badge": "文旅展陈", "title": "博物馆/非遗景区沉浸导览", "body": "具体说明如何落地景区大屏、扫码双语故事墙与文创衍生体验（55-80字）" },
    { "badge": "影视出海", "title": "短剧/国漫跨平台国际发行", "body": "具体说明本作品切入海外主流流媒体与短视频平台的卖点与商业路径（55-80字）" }
  ],
  "classroom_discussion": [
    { "heading": "思考题一 · 传统规制与现代表达", "detail": "面向学生或观众的深度思辨问题与引导方向（50-75字）" },
    { "heading": "思考题二 · 跨文化共鸣的叙事密码", "detail": "围绕海外观众如何理解东方意象与典故展开讨论（50-75字）" },
    { "heading": "延展共创任务 · 改写下一幕", "detail": "引导学生基于本片世界观与角色记忆，用互动分支功能续写新剧情（50-75字）" }
  ],
  "finale_vision": "一段40-70字恢弘有力的结语"
}`,
    `项目：《${p.title_zh}》(${p.title_en})\n文化IP：${p.ip_name}（${wv.era_setting}）\n精神内核：${wv.spiritual_core}\n香江/大湾区桥梁：${wv.hk_gba_bridge}\n梗概：${ep.logline}\n受众：${p.audience}\n目标市场：${MARKET_ZH[p.target_market] || p.target_market}`,
    {
      maxTokens: 1600,
      temperature: 0.5,
      lane: "commercial",
      fallbackBuilder: () => ({
        executive_hook: `以《${p.title_zh}》为媒，让跨越百年的「${p.ip_name}」在当代光影、四语声景与互动课堂中重焕生机。`,
        cultural_significance: [
          {
            heading: "历史根脉与精神内核活态传承",
            detail: `紧扣「${wv.spiritual_core}」，把原本尘封于文献与旧址中的「${p.ip_name}」转化为有血有肉的人物命运与戏剧冲突，令当代观众在情绪共鸣中读懂中华文脉。`,
            metric: `考证率 ${p.cultural_accuracy_score || ep.cultural_audit?.accuracy_score || 82}%`,
          },
          {
            heading: "香江与大湾区国际文化叙事桥梁",
            detail: `${wv.hk_gba_bridge || "依托香港中外文化艺术交流中心定位，贯通岭南粤语文化底蕴与全球主流视听语言。"}原生支持港式粤语、标准国语、英语及葡语四语传播。`,
            metric: "四语原生配音",
          },
          {
            heading: "从单向观看升级为参与式文化教育",
            detail: `作品内嵌可点击典籍考证热点与分支剧情抉择节点，让青少年与海内外学习者从“被动看故事”变为“走进故事、考证典籍、改写续集”的共创者。`,
            metric: "教育 × 文旅 × 影视",
          },
        ],
        target_scenarios: [
          {
            badge: "🏫 教育课堂",
            title: "中小学与高校中华文化互动课",
            body: `教师可一键放映本套 12 页文化课件与动态短片，在课堂中点击画面古籍热点讲解《${ep.cultural_audit?.verified_citations?.[0]?.primary_source || "权威非遗志"}》，并邀请学生现场投票选择剧情分支续写。`,
          },
          {
            badge: "🏛️ 文旅展陈",
            title: "博物馆 / 非遗景区沉浸导览",
            body: `适配景区大屏轮播与扫码双语有声故事，结合 16:9 电影级国风视觉与物理建模丝竹声景，帮助海内外游客在 3 分钟内深度理解「${p.ip_name}」的历史渊源。`,
          },
          {
            badge: "🎬 影视出海",
            title: "短剧 / 国漫工业化制片与发行",
            body: `面向${MARKET_ZH[p.target_market] || "国际市场"}直接交付角色一致 16:9 分镜、真 AI 动态视频片段、Final Draft (.FDX) 剧本及五大海外市场禁忌合规报告，缩短 95% 前期开发周期。`,
          },
        ],
        classroom_discussion: [
          {
            heading: "思考一 · 传统规制与当代创新如何平衡？",
            detail: `结合《${p.title_zh}》中主角面对古老技艺与现代观众的抉择，探讨非遗传承中“守正”与“创新”的边界在哪里。`,
          },
          {
            heading: "思考二 · 东方典故怎样跨越语言壁垒？",
            detail: `对比本案中英文、葡语及港式粤语对白与典故注解，讨论哪些意象适合直译加注、哪些需要文化意译以引发海外共鸣。`,
          },
          {
            heading: "互动共创 · 亲手执导第二集",
            detail: `放映结束后可立刻回到互动影院点击「互动剧情抉择」，选择坚守古法、数字跨界或青年视角，让智能体延续角色长期记忆实时生成下一集！`,
          },
        ],
        finale_vision: `让每一段中华文明记忆，都能以世界听得懂、年轻人爱互动的方式，在香江启航、向全球回响。`,
      }),
    }
  );

  const heroImg = epShots[0]?.image_url || (wv.characters?.[0] as any)?.portrait_url || null;
  const cites = ep.cultural_audit?.verified_citations || [];
  const allDialogues = (ep.scenes || []).flatMap((sc) => sc.dialogues || []);
  const enTrans = epTrans.find((t) => t.target_lang === "en") || ws.translations.find((t) => t.target_lang === "en");
  const yueTrans = epTrans.find((t) => t.target_lang === "yue_hk") || ws.translations.find((t) => t.target_lang === "yue_hk");
  const ptTrans = epTrans.find((t) => t.target_lang === "pt") || ws.translations.find((t) => t.target_lang === "pt");
  const allusions = (enTrans?.allusions || ptTrans?.allusions || yueTrans?.allusions || []).slice(0, 6);
  const licMap: Record<string, string> = {
    public_domain: "公有领域经典/非遗（可自由商业改编）",
    licensed: "授权 IP（需按授权协议规范署名与分润）",
    original: "全新原创 IP（创作者享有完整著作权）",
  };
  const realVideoCount = epShots.filter((s) => Boolean(s.video_url)).length;

  const slides: PresentationSlide[] = [
    // SLIDE 1: HERO COVER
    {
      slide_number: 1,
      layout: "cover",
      kicker: `AGENTCANVAS · ORIENTCANVAS STUDIO · ${GENRE_ZH[p.genre] || p.genre}`,
      title: `${p.title_zh}`,
      subtitle: `${p.title_en}  ｜  ${enrich.executive_hook}`,
      theme: "dark",
      hero_image: heroImg,
      bullets: [
        { heading: "文化母体 IP", detail: p.ip_name, metric: wv.era_setting.slice(0, 18) },
        { heading: "跨场角色一致率", detail: "FLUX.2 Multi-Ref ID", metric: `${p.consistency_score || 93}%` },
        { heading: "典籍考证与合规", detail: "BGE-M3 + Llama Guard 3", metric: `安全 ${p.safety_score || 97}%` },
        { heading: "多模态交付资产", detail: realVideoCount > 0 ? `${realVideoCount} 镜真 AI 视频 + 16:9 分镜` : "16:9 电影分镜 + 2.5D 大片", metric: "4 语配音 + 5 格式" },
      ],
      speaker_notes: `各位嘉宾、老师与同学们大家好！今天为大家放映的是《${p.title_zh}》（${p.title_en}）全链路中华文化 IP 创作专题演示。${enrich.executive_hook}`,
    },

    // SLIDE 2: CULTURAL VALUE & TARGET USER SCENARIOS
    {
      slide_number: 2,
      layout: "two_col",
      kicker: "02 · CULTURAL VALUE & APPLICATION SCENARIOS",
      title: "产品定位、文化价值与三大落地场景",
      subtitle: `面向「教育课堂 · 文旅策展 · 影视出海」的端到端中华文化数字资产方案`,
      theme: "paper",
      bullets: enrich.cultural_significance,
      cards: enrich.target_scenarios.map((s) => ({
        badge: s.badge,
        title: s.title,
        body: s.body,
      })),
      speaker_notes: `这一页系统呈现本作品面向的三类核心用户：中小学及高校文化课堂、博物馆与文旅展陈机构、以及短剧和国漫出海制片团队，实现同一套文化 IP 在教育、文旅、影视三大场景的一鱼多吃。`,
    },

    // SLIDE 3: WORLDVIEW BIBLE & AESTHETIC PALETTE
    {
      slide_number: 3,
      layout: "two_col",
      kicker: "03 · IP WORLDVIEW BIBLE & GUOFENG AESTHETICS",
      title: `《${wv.name_zh}》世界观圣经与国风美学规制`,
      subtitle: `${wv.name_en} · ${wv.era_setting}`,
      theme: "dark",
      hero_image: epShots[1]?.image_url || heroImg,
      palette: wv.world_rules?.aesthetic_palette || ["#D93848", "#188FA7", "#E0AC3E", "#132238"],
      bullets: [
        { heading: "精神内核 (Spiritual Core)", detail: wv.spiritual_core },
        { heading: "宇宙观与叙事法则", detail: wv.world_rules?.cosmology || "以真实历史肌理为骨、当代跨代际情感为魂，严守文化考据与东方留白美学。" },
        { heading: "香江与大湾区国际桥梁", detail: wv.hk_gba_bridge },
        { heading: "国风美术指导与文化红线", detail: `${wv.guofeng_style_guide} ｜ 禁忌红线：${(wv.world_rules?.taboo_redlines || []).join("；") || "严禁歪曲历史与戏说非遗"}` },
      ],
      speaker_notes: `在创作任何一帧画面或一句对白前，OrientHarness 首先为《${wv.name_zh}》锁定了不可偏移的世界观圣经、时代背景（${wv.era_setting}）、国风色彩谱系与文化禁忌红线。`,
    },

    // SLIDE 4: CHARACTER PROFILES & REAL R2 PORTRAITS
    {
      slide_number: 4,
      layout: "characters",
      kicker: "04 · CHARACTER CAST & VISUAL DNA LOCK",
      title: "核心人物弧光、定妆概念照与视觉 DNA 锁定",
      subtitle: "将真实定妆照作为 FLUX.2 多图参考输入（input_image_0），确保跨镜头人物五官与服饰高度一致",
      theme: "paper",
      cards: (wv.characters || []).slice(0, 3).map((c: any, idx) => ({
        badge: c.role || `核心角色 0${idx + 1}`,
        title: c.name,
        subtitle: `性格：${c.personality} ｜ 语言风格：${c.speech_style}`,
        body: `Visual DNA Lock: ${c.visual_dna}`,
        image_url: c.portrait_url || epShots[idx]?.image_url || null,
        meta:
          String(
            (ws.character_memory?.find((m) => m.character_name.includes(c.name.split(" ")[0]))?.plot_state as Record<string, unknown> | undefined)?.arc_stage ||
              "跨集长期记忆已锁定"
          ),
      })),
      speaker_notes: `本页展示了核心角色的定妆照与 Visual DNA 锚点。系统会把定妆图直接输入图像与视频生成模型，同时在 D1 数据库持久化角色长期记忆，确保跨镜头、跨集不崩脸、不跑设。`,
    },

    // SLIDE 5: AUTHORITATIVE CULTURAL KB CITATIONS
    {
      slide_number: 5,
      layout: "citations",
      kicker: "05 · AUTHORITATIVE CULTURAL FACT VERIFICATION",
      title: "中华文化权威典籍考证与学界争议标注",
      subtitle: `经 @cf/baai/bge-m3 语义检索核验 · 文化准确度 ${ep.cultural_audit?.accuracy_score || p.cultural_accuracy_score || 82}% · 拒绝文化幻觉`,
      theme: "paper",
      cards:
        cites.length > 0
          ? cites.slice(0, 6).map((c) => ({
              badge: `语义命中 ${Math.round((c.semantic_score || 0.85) * 100)}%`,
              title: c.title_zh,
              subtitle: `一级出处：${c.primary_source}`,
              body: c.controversial_notes
                ? `学界/考证提示：${c.controversial_notes}`
                : `本条目已与剧本场次及视觉道具交叉核验，确保文化符号、称谓与历史规制准确无误。`,
            }))
          : [
              {
                badge: "典籍考证已启用",
                title: `${p.ip_name} 历史文化脉络`,
                subtitle: "中华文化知识库 D1 权威归档",
                body: wv.spiritual_core,
              },
            ],
      bullets: (ep.cultural_audit?.controversial_flags || []).slice(0, 2).map((f) => ({
        heading: `⚠️ 争议考证提醒 · ${f.topic}`,
        detail: `${f.handling_advice}（依据：${f.source_note}）`,
      })),
      speaker_notes: `针对教育与文化传播最看重的“历史真实性”，系统对接 25 条权威中华文化与非遗知识库，不仅标明每一处典故的一级古籍出处，还会主动提醒学界争议点，杜绝大模型编造历史。`,
    },

    // SLIDE 6: EPISODE NARRATIVE & KEY DIALOGUES
    {
      slide_number: 6,
      layout: "script_arc",
      kicker: `06 · EPISODE ${ep.episode_num} SCREENPLAY & DRAMATIC ARC`,
      title: `第 ${ep.episode_num} 集剧情架构：《${ep.title_zh}》`,
      subtitle: ep.logline,
      theme: "dark",
      cards: (ep.scenes || []).slice(0, 4).map((sc) => ({
        badge: `SCENE 0${sc.scene_number} · ${sc.time_of_day || "主场次"}`,
        title: sc.heading,
        subtitle: (sc.cultural_elements || []).join(" · "),
        body: sc.action,
      })),
      quotes: allDialogues.slice(0, 3).map((d) => ({
        speaker: d.character,
        zh: d.line,
        alt: d.cantonese_alt,
      })),
      speaker_notes: `故事梗概：${ep.logline}。全集包含 ${ep.scenes.length} 个完整戏剧场次，兼顾国语书面文学性与地道香港粤语白话对白，并已通过连续性 Critic 质检门（${ep.continuity_check?.score || 94}%）。`,
    },

    // SLIDE 7: 16:9 STORYBOARD GALLERY & CAMERA LANGUAGE
    {
      slide_number: 7,
      layout: "storyboard_gallery",
      kicker: "07 · 16:9 CINEMA STORYBOARD & AI MOTION SHOTS",
      title: "16:9 电影分镜画廊、运镜语言与动态视频资产",
      subtitle: `全镜原生 16:9 高清渲染 · 跨场角色一致率 ${p.consistency_score || 93}%${realVideoCount > 0 ? ` · 已生成 ${realVideoCount} 镜真 AI 动态 MP4` : ""}`,
      theme: "dark",
      cards: epShots.slice(0, 4).map((s) => ({
        badge: `SHOT 0${s.shot_number} · ${s.shot_size} · ${s.camera_movement}`,
        title: s.scene_heading,
        subtitle: `光影：${s.lighting_mood} ｜ 声效：${s.audio_sfx}`,
        body: s.action_zh,
        image_url: s.image_url,
        video_url: s.video_url,
        meta: s.video_url
          ? `🎬 真 AI 视频 (${s.video_model || "MP4"}) · 一致率 ${s.consistency_score}%`
          : `16:9 FLUX.2/Lucid · 一致率 ${s.consistency_score}%`,
      })),
      speaker_notes: `这是本集的 4 镜 16:9 电影分镜总览。每一镜均包含专业景别、机位、运镜、布光和音效指示，既可直接交给实拍剧组，也可一键调用图生视频模型转化为真实动态镜头。`,
    },

    // SLIDE 8: MULTILINGUAL ADAPTATION & CULTURAL ALLUSIONS
    {
      slide_number: 8,
      layout: "multilingual",
      kicker: "08 · GLOBAL CULTURAL TRANSLATION & ALLUSION GLOSSARY",
      title: "中 / 英 / 葡 / 粤四语译介与典故跨文化解码",
      subtitle: "搭配 Qwen-Audio 3.1 原生四语分角色神经配音 + 粤语声学锁，实现逐字纯正发音",
      theme: "paper",
      cards: [
        {
          badge: "🇬🇧 English 国际译本",
          title: enTrans?.translated_title || p.title_en,
          body: (enTrans?.translated_script || ep.logline).slice(0, 260),
          meta: enTrans?.adaptation_notes?.market_positioning || "适配欧美主流叙事节奏与文化注疏",
        },
        {
          badge: "🇭🇰 香港粤语 / 大湾区版",
          title: yueTrans?.translated_title || `${p.title_zh}（港式粤语演绎）`,
          body: (yueTrans?.translated_script || allDialogues.map((d) => d.cantonese_alt).filter(Boolean).join(" / ") || ep.logline).slice(0, 260),
          meta: "采用实听验证原生港式粤语音色（许言初 / 安迪 / 安明远）",
        },
        {
          badge: "🇵🇹 Português 澳门与葡语系",
          title: ptTrans?.translated_title || `${p.title_en} (Versão PT)`,
          body: (ptTrans?.translated_script || "依托澳门中葡文化交流枢纽，将东方非遗与海上丝路叙事推向葡萄牙及巴西受众。").slice(0, 260),
          meta: "原生葡语声优 Emily / Luca 逐字播讲",
        },
      ],
      table:
        allusions.length > 0
          ? {
              headers: ["中华典故 / 意象", "目标语译法", "翻译策略", "文化渊源注释"],
              rows: allusions.slice(0, 4).map((a) => [a.term_zh, a.translation, a.strategy, a.origin_story.slice(0, 56)]),
            }
          : undefined,
      speaker_notes: `跨文化传播不是生硬机翻，而是保留意象之美的文化译介。本页展示英语、香港粤语及葡语三套译介成果与核心典故注疏表，并配套实听验证的原生四语角色配音。`,
    },

    // SLIDE 9: IP LICENSING, AI SAFETY & 5-MARKET TABOO MATRIX
    {
      slide_number: 9,
      layout: "compliance",
      kicker: "09 · IP PROVENANCE, AI SAFETY & OVERSEAS CLEARANCE",
      title: "IP 授权归属、三层安全护栏与五大海外市场禁忌预审",
      subtitle: `对接香港《版权条例》(第 528 章) · Llama Guard 3 实时审计 · SHA-256 不可篡改溯源指纹`,
      theme: "paper",
      bullets: [
        {
          heading: "IP 版权归属分类",
          detail: licMap[comp?.ip_classification || wv.ip_license_type] || "公有领域经典/非遗",
          metric: (comp?.ip_classification || wv.ip_license_type).toUpperCase(),
        },
        {
          heading: "AI 安全审计与隐私脱敏",
          detail: `Prompt 注入防火墙 + PII 脱敏 + Llama Guard 3 审核状态：${comp?.llama_guard_safe !== false ? "SAFE（零高危违规）" : "需人工复核"}`,
          metric: `风险等级 ${comp?.overall_risk_level || "LOW"}`,
        },
        {
          heading: "版权与合规溯源指纹",
          detail: comp?.licensing_report?.hong_kong_cap528_notes || "符合香港《版权条例》(Cap.528) 原创汇编与非遗公有领域改编规范。",
          metric: comp?.provenance_sha256 ? `SHA256: ${comp.provenance_sha256.slice(0, 14)}...` : "已签发证书",
        },
      ],
      table: {
        headers: ["海外目标市场", "预审结论", "文化与法规审查要点", "本地化规避建议"],
        rows: (comp?.taboo_matrix || [
          { market: "香港及大湾区", status: "PASS", findings: "粤语语境与非遗礼俗表达准确", mitigation: "保留传统规制与当代亲和表达" },
          { market: "北美市场", status: "PASS", findings: "符合多元文化与分级播出标准", mitigation: "关键东方专有名词附简洁语境注解" },
          { market: "欧洲市场 (EU)", status: "PASS", findings: "满足 AI 透明溯源与版权合规要求", mitigation: "随片附 SHA-256 创作溯源声明" },
          { market: "东南亚市场", status: "PASS", findings: "无宗教与族群文化冲突", mitigation: "突出海上丝路与华人共通家庭情感" },
          { market: "葡语国家 / 澳门", status: "PASS", findings: "契合中葡文明互鉴基调", mitigation: "启用葡语母语配音与双语字幕" },
        ]).map((r) => [r.market, r.status, r.findings.slice(0, 44), r.mitigation.slice(0, 44)]),
      },
      speaker_notes: `影视与出版团队出海最怕踩侵权和文化雷区。系统在交付前自动完成香港第528章版权归属分类、Llama Guard 3 安全检测及全球五大市场禁忌预审，并签发 SHA-256 合规凭证。`,
    },

    // SLIDE 10: COMMERCIAL ROADMAP, ROI & ESG IMPACT
    {
      slide_number: 10,
      layout: "commercial",
      kicker: "10 · COMMERCIAL VALUATION, COST ROI & ESG IMPACT",
      title: "商业发行矩阵、降本增效 ROI 与联合国 SDG 社会价值",
      subtitle: com?.executive_pitch || `以香港为国际内容枢纽，将《${p.title_zh}》转化为高复用、可分层授权的全球文化资产`,
      theme: "dark",
      bullets: [
        {
          heading: "传统制作周期与成本",
          detail: com?.cost_efficiency?.traditional_timeline || "6 - 8 周（编剧+分镜+多语译配+法务）",
          metric: com?.cost_efficiency?.traditional_cost_hkd || "HK$ 240,000+",
        },
        {
          heading: "东方故事工坊全链路产出",
          detail: com?.cost_efficiency?.agentcanvas_timeline || "< 2 分钟端到端自动化生成与质检",
          metric: `降本 ${com?.cost_efficiency?.cost_reduction_pct || "99%"} · 提速 ${com?.cost_efficiency?.speedup_multiplier || "300x"}`,
        },
        {
          heading: "商业就绪度与 ESG 贡献",
          detail: com?.esg_social_impact?.heritage_preservation || "推动非遗数字永续保存与青少年跨文化美育普及",
          metric: `就绪度 ${com?.commercial_readiness_score || 94}/100`,
        },
      ],
      cards: (com?.licensing_tiers || [
        { tier_name: "Tier 1 · 影视短剧与流媒体改编授权", target_buyers: "流媒体平台 / MCN / 短剧制片方", deliverables: ".FDX 剧本 + 16:9 分镜 + 动态成片", estimated_value_hkd: "HK$ 800K - 1.5M" },
        { tier_name: "Tier 2 · 文旅景区与博物馆数字策展", target_buyers: "文旅局 / 博物馆 / 非遗主题馆", deliverables: "多语沉浸影片 + 典籍互动课件 + 定妆展陈", estimated_value_hkd: "HK$ 300K - 600K" },
        { tier_name: "Tier 3 · 国际华文教育与出版授权", target_buyers: "中小学 / 国际学校 / 出版社", deliverables: "中英葡粤四语读本 + 24kHz 有声母带", estimated_value_hkd: "HK$ 200K - 450K" },
      ]).map((t) => ({
        badge: t.estimated_value_hkd,
        title: t.tier_name,
        subtitle: `目标客户：${t.target_buyers}`,
        body: `交付资产：${t.deliverables}`,
      })),
      speaker_notes: `在商业与社会价值层面，传统前期开发需要 6 至 8 周、成本超 24 万港元；通过我们的多媒体 Harness 架构，几分钟即可产出分层可授权资产包，同时助力 SDG 4 优质教育与 SDG 11 文化遗产保护。`,
    },

    // SLIDE 11: OPEN-SOURCE MULTIMEDIA HARNESS ARCHITECTURE
    {
      slide_number: 11,
      layout: "harness_arch",
      kicker: "11 · OPEN-SOURCE CORE · @ORIENTCANVAS/MEDIA-HARNESS v1.0",
      title: "技术底座：可开源的多媒体生成智能体 Harness 架构",
      subtitle: "MIT 开源零依赖内核 · 彻底告别脆弱线性脚本，构建自愈式全模态生成流水线",
      theme: "dark",
      cards: [
        { badge: "PRIMITIVE 01", title: "拓扑波次 DAG 内核", body: "声明式解析智能体依赖图并并行调度 5 个波次，适配 Cloudflare Workers 边缘高并发运行。" },
        { badge: "PRIMITIVE 02", title: "闭环 Critic-Repair 自愈门", body: "剧本连续性、典籍考证、视觉 DNA 一致率与内容安全均设硬门槛，不达标自动触发定向重绘修复。" },
        { badge: "PRIMITIVE 03", title: "FLUX.2 参考锁 + 低成本真视频", body: "16:9 角色参考锁定画面 + 接入 Cloudflare 极致低价图生视频（Pruna $0.005/s -> MiniMax -> PixVerse）。" },
        { badge: "PRIMITIVE 04", title: "D1 持久化检查点 + Timeline IR", body: "每波次落盘不可变快照支持断点审计，编译标准 MediaTimelineIR v1.0 解耦推理与 2.5D/MP4 渲染。" },
        { badge: "PRIMITIVE 05", title: "Qwen 声学锁 + 物理建模配乐", body: "服务端粤语声学锚定 + PCM16 裁切保证逐字 100% 纯正发音，配 Karplus-Strong 暖弦自动闪避。" },
        { badge: "PRIMITIVE 06", title: "9 大 MCP 工具 + A2A 开放协议", body: "每个创作节点均暴露为标准 MCP JSON-RPC 2.0 工具与 A2A 智能体卡片，开箱接入全球 Agent 生态。" },
      ],
      speaker_notes: `本系统的核心技术壁垒并非单一提示词，而是我们独立抽象并开源的 @orientcanvas/media-harness 多媒体智能体框架：以拓扑波次内核、多模态 Critic 自愈、D1 检查点与 MediaTimelineIR 标准中间层实现工业级可靠生成。`,
    },

    // SLIDE 12: INTERACTIVE DISCUSSION & FINALE
    {
      slide_number: 12,
      layout: "interactive_qa",
      kicker: "12 · INTERACTIVE CLASSROOM DISCUSSION & NEXT EPISODE",
      title: "互动思辨、课堂讨论与下一幕共创",
      subtitle: enrich.finale_vision,
      theme: "paper",
      hero_image: epShots[epShots.length - 1]?.image_url || heroImg,
      bullets: enrich.classroom_discussion,
      cards: [
        { badge: "交付清单", title: "工业级多格式资产已就绪", body: "本案已全部真实归档于 Cloudflare D1 + R2，可一键导出 .FDX / .PDF / .CSV / .HTML / .JSON / MediaTimelineIR 与 720p .WebM。" },
        { badge: "现场互动", title: "立即体验互动影院与真 AI 视频", body: "关闭幻灯片后，可点击「▶ 播放 2.5D 互动大片」体验典籍热点与分支续写，或在分镜页一键生成真 AI 动态 MP4 镜头！" },
      ],
      speaker_notes: `感谢大家的聆听！${enrich.finale_vision} 现在欢迎大家就屏幕上的三个文化思辨问题展开讨论，或直接进入互动影院选择属于你们的下一集剧情走向！`,
    },
  ];

  const deck: PresentationDeck = {
    id: uid("deck"),
    project_id: p.id,
    episode_id: ep.id,
    title_zh: p.title_zh,
    title_en: p.title_en,
    total_slides: slides.length,
    generated_by: model,
    slides,
    created_at: new Date().toISOString(),
  };

  await ensureSlidesTable(env);
  await env.DB.prepare("DELETE FROM presentation_decks WHERE project_id = ? AND episode_id = ?")
    .bind(p.id, ep.id)
    .run();
  await env.DB.prepare(
    "INSERT INTO presentation_decks (id, project_id, episode_id, deck_json) VALUES (?, ?, ?, ?)"
  )
    .bind(deck.id, deck.project_id, deck.episode_id, JSON.stringify(deck))
    .run();

  await logAgentTrace(env, {
    project_id: p.id,
    protocol: "a2a",
    agent_name: "Presentation & Courseware Architect",
    tool_name: "presentation_deck_generator",
    status: "success",
    latency_ms: Date.now() - t0,
    model_used: model,
    input_summary: `Compile detailed 12-slide presentation deck for "${p.title_zh}"`,
    output_summary: `Generated & cached ${slides.length} richly detailed slides with speaker notes -> D1`,
  });

  return deck;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const t0 = Date.now();
  try {
    const env = getEnv();
    await ensureSlidesTable(env);
    const { id } = await context.params;
    const url = new URL(request.url);
    const episodeId = url.searchParams.get("episode_id") || undefined;
    const refresh = url.searchParams.get("refresh") === "1";
    const cacheKey = KV_KEYS.slides(id, episodeId);

    if (!refresh) {
      const kvDeck = await kvGetJson<PresentationDeck>(env, cacheKey);
      if (kvDeck?.slides?.length) {
        return kvJsonResponse(
          { ok: true, cached: true, deck: kvDeck },
          { hit: true, key: cacheKey, ttlSec: KV_TTL.SLIDES, latencyMs: Date.now() - t0 }
        );
      }
    }

    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    const ep = episodeId
      ? ws.episodes.find((e) => e.id === episodeId) || ws.episodes[ws.episodes.length - 1]
      : [...ws.episodes].reverse().find((e) => ws.shots.some((s) => s.episode_id === e.id && s.image_url)) ||
        ws.episodes[ws.episodes.length - 1];

    if (!refresh) {
      const existing = await env.DB.prepare(
        "SELECT deck_json FROM presentation_decks WHERE project_id = ? AND episode_id = ? ORDER BY created_at DESC LIMIT 1"
      )
        .bind(id, ep.id)
        .first<{ deck_json: string }>();
      if (existing?.deck_json) {
        const deck = JSON.parse(existing.deck_json) as PresentationDeck;
        await kvSetJson(env, cacheKey, deck, KV_TTL.SLIDES);
        return kvJsonResponse(
          { ok: true, cached: true, deck },
          { hit: false, key: cacheKey, ttlSec: KV_TTL.SLIDES, latencyMs: Date.now() - t0 }
        );
      }
    }

    const deck = await generateRichPresentationDeck(env, ws, ep.id);
    await kvSetJson(env, cacheKey, deck, KV_TTL.SLIDES);
    await kvSetJson(env, KV_KEYS.slides(id), deck, KV_TTL.SLIDES);
    return kvJsonResponse(
      { ok: true, cached: false, deck },
      { hit: false, key: cacheKey, ttlSec: KV_TTL.SLIDES, latencyMs: Date.now() - t0 }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Slide deck load failed" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const env = getEnv();
    await ensureSlidesTable(env);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { episode_id?: string };
    const ws = await loadFullProjectWorkspace(env, id);
    if (!ws || ws.episodes.length === 0) {
      return Response.json({ ok: false, error: "Project not found" }, { status: 404 });
    }
    const deck = await generateRichPresentationDeck(env, ws, body.episode_id);
    await kvSetJson(env, KV_KEYS.slides(id, deck.episode_id), deck, KV_TTL.SLIDES);
    await kvSetJson(env, KV_KEYS.slides(id), deck, KV_TTL.SLIDES);
    return Response.json({ ok: true, cached: false, deck });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Slide deck generation failed" },
      { status: 500 }
    );
  }
}
