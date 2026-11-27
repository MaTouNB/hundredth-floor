/**
 * 《死后第一百层》— shipped content tables (browser + Node via globalThis)
 */
(function (root) {
  "use strict";

  const MAX_FLOOR = 20;

  /** Explicit 20-floor run structure */
  const FLOOR_PLAN = [
    { floor: 1, type: "event", chapter: "苏醒" },
    { floor: 2, type: "combat", chapter: "苏醒" },
    { floor: 3, type: "event", chapter: "苏醒" },
    { floor: 4, type: "forget", chapter: "第一次减重" },
    { floor: 5, type: "combat", chapter: "追索" },
    { floor: 6, type: "event", chapter: "追索" },
    { floor: 7, type: "combat", chapter: "追索" },
    { floor: 8, type: "forget", chapter: "第二次减重" },
    { floor: 9, type: "event", chapter: "裂缝" },
    { floor: 10, type: "midboss", chapter: "半塔守门" },
    { floor: 11, type: "event", chapter: "重写" },
    { floor: 12, type: "forget", chapter: "第三次减重" },
    { floor: 13, type: "combat", chapter: "重写" },
    { floor: 14, type: "event", chapter: "重写" },
    { floor: 15, type: "combat", chapter: "高塔" },
    { floor: 16, type: "forget", chapter: "第四次减重" },
    { floor: 17, type: "event", chapter: "高塔" },
    { floor: 18, type: "combat", chapter: "高塔" },
    { floor: 19, type: "event", chapter: "出生前夜" },
    { floor: 20, type: "boss", chapter: "完整人格" }
  ];

  const memories = {
    father_bicycle: {
      id: "father_bicycle", title: "父亲松开的手", type: "亲密", cost: 2,
      description: "你学骑自行车时，他说会一直扶着。回头时，他已经站在很远的地方。",
      skill: "独自前行", skillText: "造成 8 伤害，并获得 4 点护盾。",
      echo: "没有松手的父亲", echoTrait: "他会替你承受一切，也拒绝让你继续向上。"
    },
    sister_umbrella: {
      id: "sister_umbrella", title: "妹妹的红伞", type: "创伤", cost: 2,
      description: "暴雨吞没街道时，你抓住了伞，却没有抓住她。",
      skill: "雨中回身", skillText: "恢复 7 生命；生命低于一半时额外造成 5 伤害。",
      echo: "寻找哥哥的女孩", echoTrait: "她从未责怪你。正因如此，她无法被轻易击退。"
    },
    convenience_light: {
      id: "convenience_light", title: "凌晨便利店的灯", type: "日常", cost: 1,
      description: "那盏灯从不询问你为什么失眠，只在你推门时发出一声欢迎。",
      skill: "普通的一分钟", skillText: "恢复 4 生命与 4 身份完整度。",
      echo: "永不打烊的店员", echoTrait: "它用重复的日常拖住时间，让人忘记继续前进。"
    },
    graduation_applause: {
      id: "graduation_applause", title: "毕业礼堂的掌声", type: "荣耀", cost: 3,
      description: "你记得所有人为你鼓掌，却想不起台下最希望被你看见的人。",
      skill: "成为焦点", skillText: "造成 14 伤害，但失去 3 身份完整度。",
      echo: "空席上的观众", echoTrait: "掌声越响，它越确信你从未真正成功。"
    },
    hospital_door: {
      id: "hospital_door", title: "没有推开的病房门", type: "创伤", cost: 2,
      description: "门把手很冷。你在门外站了十一分钟，然后转身离开。",
      skill: "迟到的探望", skillText: "造成 6 伤害，使敌人下一次攻击降低 5 点。",
      echo: "门后的呼吸", echoTrait: "每一次攻击都像敲门，而门从不打开。"
    },
    rain_promise: {
      id: "rain_promise", title: "雨站台上的承诺", type: "亲密", cost: 2,
      description: "你说无论发生什么都会回来。后来，你把这句话解释成了告别。",
      skill: "仍然回来", skillText: "造成 9 伤害，并吸取其中 4 点生命。",
      echo: "等到末班车的人", echoTrait: "它不会追赶你，只会让离开变得越来越困难。"
    },
    medal_box: {
      id: "medal_box", title: "抽屉里的旧奖牌", type: "荣耀", cost: 2,
      description: "奖牌背面刻着日期。你已经记不起那天为何值得庆祝。",
      skill: "借来的胜利", skillText: "本次造成 5 伤害；接下来两次普通攻击各 +3 伤害。",
      echo: "冠军的空壳", echoTrait: "它把每一次失败都计算为不可饶恕。"
    },
    nonexistent_sister: {
      id: "nonexistent_sister", title: "我从来没有妹妹", type: "虚假", cost: 4,
      description: "只要否认得足够彻底，雨夜里就没有任何人需要被拯救。",
      skill: "删除事实", skillText: "造成 20 伤害，但失去 8 身份完整度。",
      echo: "未发生之物", echoTrait: "它不是某个人，而是被否认后仍然存在的可能性。"
    },
    mother_sheets: {
      id: "mother_sheets", title: "晒过太阳的床单", type: "日常", cost: 1,
      description: "你记得阳光、肥皂和棉布的气味，却看不清晾床单的人。",
      skill: "熟悉的气味", skillText: "恢复 3 生命；清除敌人的削弱效果。",
      echo: "无人的晾衣台", echoTrait: "风吹起床单，像有人始终站在后面。"
    },
    rescue_rope: {
      id: "rescue_rope", title: "断裂的救援绳", type: "创伤", cost: 3,
      description: "你记得自己拉住过那个人，也记得绳索最终从掌心滑走。",
      skill: "再拉一次", skillText: "造成 11 伤害；若敌人生命低于 40%，再造成 5 伤害。",
      echo: "坠落者的重量", echoTrait: "它不是敌人，而是一股永远拉不回来的重量。"
    },
    recorder_voice: {
      id: "recorder_voice", title: "录音笔里的最后一句", type: "日常", cost: 1,
      description: "杂音之后，有人说：如果你听到这里，说明我已经忘了。",
      skill: "重复播放", skillText: "获得 3 意志，并使下一次记忆技能消耗 -1。",
      echo: "循环播放的声音", echoTrait: "它把同一句话说到意义完全磨损。"
    },
    first_paycheck: {
      id: "first_paycheck", title: "第一份工资单", type: "日常", cost: 1,
      description: "数字很小，你却把它拍给了家里。那条消息始终显示已读。",
      skill: "证明自己活着", skillText: "恢复 5 生命；获得 1 碎片。",
      echo: "未读回执", echoTrait: "它反复发送同一条已读，却从不回复。"
    },
    burned_letter: {
      id: "burned_letter", title: "烧了一半的信", type: "创伤", cost: 2,
      description: "灰烬里还能辨认「对不起」三个字。你不记得是写给谁的。",
      skill: "未寄出的歉意", skillText: "造成 7 伤害；若本回合曾防御，再造成 4 伤害。",
      echo: "收信人空白", echoTrait: "它坚持你欠过一封永远寄不到的信。"
    },
    rooftop_wind: {
      id: "rooftop_wind", title: "天台的风", type: "亲密", cost: 2,
      description: "有人说「别跳」，你说「我只是看夜景」。后来你们都没再提起。",
      skill: "抓住栏杆", skillText: "获得 6 点护盾，并恢复 2 意志。",
      echo: "仍在栏杆边的人", echoTrait: "它不推你，只是让往上走变得困难。"
    },
    forged_smile: {
      id: "forged_smile", title: "合影里的假笑", type: "虚假", cost: 3,
      description: "照片里每个人都很开心。你记得快门响时你在想别的事。",
      skill: "完美表情", skillText: "造成 12 伤害；身份 -5。",
      echo: "被P掉的影子", echoTrait: "它只保留笑脸，删除所有真实的表情。"
    },
    library_key: {
      id: "library_key", title: "图书馆的备用钥匙", type: "日常", cost: 1,
      description: "闭馆后你常在书架之间坐到天亮。没有人查过你的卡。",
      skill: "闭馆时刻", skillText: "恢复 6 生命；下一次受到的伤害 -3。",
      echo: "永不闭馆的管理员", echoTrait: "它用安静把你留在过期的借书单上。"
    },
    broken_watch: {
      id: "broken_watch", title: "停在三点的表", type: "创伤", cost: 2,
      description: "事故之后表针再没动过。你把它放进抽屉，却每天打开看一眼。",
      skill: "冻结的三分钟", skillText: "造成 5 伤害；敌人下两次攻击各 -2。",
      echo: "重复的三点整", echoTrait: "每个回合它都把时间拨回出事的那一刻。"
    },
    stage_light: {
      id: "stage_light", title: "追光灯下的空白", type: "荣耀", cost: 3,
      description: "所有人在等你开口。你张开嘴，什么也没说出来。",
      skill: "无声谢幕", skillText: "造成 10 伤害并获得 3 意志；身份 -2。",
      echo: "仍在鼓掌的黑暗", echoTrait: "掌声不停，直到你承认自己不配站在那里。"
    },
    neighbor_soup: {
      id: "neighbor_soup", title: "隔壁递来的一碗汤", type: "日常", cost: 1,
      description: "门缝外只看见一双老人的手。汤是温的，你却不记得道过谢。",
      skill: "陌生的温度", skillText: "恢复 8 生命。",
      echo: "仍在敲门的邻居", echoTrait: "它只重复：汤凉了，再热一碗。"
    },
    deleted_chat: {
      id: "deleted_chat", title: "清空的对话框", type: "虚假", cost: 3,
      description: "你把整段聊天记录删掉，好像那样就能撤销说出的话。",
      skill: "未发送", skillText: "造成 15 伤害；身份 -6；获得 1 碎片。",
      echo: "对方正在输入…", echoTrait: "省略号无限延长，消息永远到不了。"
    },
    childhood_map: {
      id: "childhood_map", title: "画错的回家路线", type: "亲密", cost: 2,
      description: "你把家画在地图的另一边。多年后才发现，是你自己走反了。",
      skill: "重新标点", skillText: "造成 6 伤害；身份 +3；清除自身减益意味的护盾重置为 0 后获得 3 护盾。",
      echo: "走反的小孩", echoTrait: "它坚持错误的路线才是唯一的家。"
    },
    glass_shard: {
      id: "glass_shard", title: "掌心里的玻璃渣", type: "创伤", cost: 2,
      description: "你砸碎了镜子，又一片片捡起来。血比倒影更真实。",
      skill: "以伤换伤", skillText: "失去 4 生命，造成 16 伤害。",
      echo: "碎镜中的自己", echoTrait: "每一片都映出你不想承认的表情。"
    }
  };

  const archetypes = {
    rescuer: {
      name: "负重者", sigil: "绳", tagline: "你相信自己死于一次失败的救援。",
      detail: ["生命 44", "偏向执着与接受", "初始记忆：救援绳、红伞、便利店"],
      hp: 44, identity: 72, axes: { accept: -18, attach: -30, truth: -8 },
      starter: ["rescue_rope", "sister_umbrella", "convenience_light"]
    },
    runaway: {
      name: "逃亡者", sigil: "门", tagline: "你相信自己死在离开某个人之后。",
      detail: ["生命 38", "偏向否认与遗忘", "初始记忆：病房门、雨站台、虚假妹妹"],
      hp: 38, identity: 64, axes: { accept: 28, attach: 25, truth: 38 },
      starter: ["hospital_door", "rain_promise", "nonexistent_sister"]
    },
    witness: {
      name: "记录者", sigil: "声", tagline: "你相信死亡前唯一重要的事，是留下证词。",
      detail: ["生命 40", "偏向真实与克制", "初始记忆：录音笔、旧奖牌、床单"],
      hp: 40, identity: 78, axes: { accept: -4, attach: 3, truth: -32 },
      starter: ["recorder_voice", "medal_box", "mother_sheets"]
    }
  };

  const eventPool = [
    {
      id: "father_event", title: "没有学生的教室", text: "黑板上写着你的名字。讲台后的男人说，他参加过你的毕业典礼；你记得那个座位一直是空的。",
      choices: [
        { label: "相信自己的版本", sub: "身份 +4，偏向执着；可能获得《毕业礼堂的掌声》。", effect: { identity: 4, axes: { attach: -8 }, memory: "graduation_applause" } },
        { label: "允许两种记忆同时存在", sub: "生命 +5，偏向接受。", effect: { hp: 5, axes: { accept: -10 } } },
        { label: "把黑板擦干净", sub: "碎片 +2，身份 -4，偏向遗忘。", effect: { fragments: 2, identity: -4, axes: { attach: 10 } } }
      ]
    },
    {
      id: "hospital_event", title: "重复十一分钟的走廊", text: "秒针每走完一圈，病房门就回到未被推开的状态。门后有人叫你的名字，但声音每次都不一样。",
      choices: [
        { label: "推门进去", sub: "失去 5 生命，身份 +7，偏向接受；可能获得《病房门》。", effect: { hp: -5, identity: 7, axes: { accept: -12 }, memory: "hospital_door" } },
        { label: "记录每一种声音", sub: "意志充满，碎片 +1，偏向真实。", effect: { resolve: 6, fragments: 1, axes: { truth: -10 } } },
        { label: "否认门后有人", sub: "身份 -5，偏向虚构；获得强力虚假记忆的机会。", effect: { identity: -5, axes: { truth: 14 }, memory: "nonexistent_sister" } }
      ]
    },
    {
      id: "store_event", title: "凌晨三点零七分", text: "便利店里没有商品，只有写着不同年份的收银小票。店员问：你想购买哪一天的普通生活？",
      choices: [
        { label: "买一个没有发生任何事的星期二", sub: "生命 +8，获得日常记忆。", effect: { hp: 8, memory: "convenience_light" } },
        { label: "买自己死亡前一天", sub: "身份 +8，但偏向执着。", effect: { identity: 8, axes: { attach: -12 } } },
        { label: "不购买，只向店员道谢", sub: "碎片 +2，偏向接受。", effect: { fragments: 2, axes: { accept: -8 } } }
      ]
    },
    {
      id: "platform_event", title: "永远不开来的末班车", text: "站台广播不断念出你曾经答应过要回来的人。每一个名字都比上一个更陌生。",
      choices: [
        { label: "留在站台等一个名字变熟悉", sub: "身份 +5，生命 -3，获得《雨站台上的承诺》。", effect: { identity: 5, hp: -3, memory: "rain_promise", axes: { attach: -7 } } },
        { label: "搭上没有目的地的列车", sub: "直接获得碎片 +3，偏向遗忘。", effect: { fragments: 3, axes: { attach: 12 } } },
        { label: "撕掉时刻表", sub: "偏向否认与虚构，意志 +2。", effect: { axes: { accept: 8, truth: 10 }, resolve: 2 } }
      ]
    },
    {
      id: "rooftop_event", title: "风很大的天台", text: "栏杆外是没有颜色的城市。有人的影子站在你身边，却没有体温。",
      choices: [
        { label: "抓住栏杆向下看", sub: "生命 -4，身份 +6，获得《天台的风》。", effect: { hp: -4, identity: 6, memory: "rooftop_wind", axes: { accept: -8 } } },
        { label: "对影子说「我还好」", sub: "身份 -3，碎片 +2，偏向虚构。", effect: { identity: -3, fragments: 2, axes: { truth: 10 } } },
        { label: "转身回楼梯间", sub: "生命 +4，偏向遗忘。", effect: { hp: 4, axes: { attach: 8 } } }
      ]
    },
    {
      id: "library_event", title: "逾期的借书单", text: "管理员把一张泛黄的单子推过来。书名是你的姓名，归还日期是你的忌日。",
      choices: [
        { label: "承认逾期并续借", sub: "身份 +5，获得《图书馆钥匙》。", effect: { identity: 5, memory: "library_key", axes: { truth: -8 } } },
        { label: "说那不是我的名字", sub: "碎片 +2，身份 -4，偏向否认。", effect: { fragments: 2, identity: -4, axes: { accept: 10 } } },
        { label: "把单子折成纸飞机", sub: "意志 +3，偏向遗忘。", effect: { resolve: 3, axes: { attach: 9 } } }
      ]
    },
    {
      id: "mirror_event", title: "只有你的试衣间", text: "镜子里的人动作慢半拍。它问：你是来换一身没有伤口的皮肤吗？",
      choices: [
        { label: "打碎镜子", sub: "生命 -6，获得《掌心里的玻璃渣》，偏向执着。", effect: { hp: -6, memory: "glass_shard", axes: { attach: -10 } } },
        { label: "与慢半拍的自己握手", sub: "身份 +6，偏向接受。", effect: { identity: 6, axes: { accept: -12 } } },
        { label: "换上它递来的完美笑容", sub: "获得《合影里的假笑》，身份 -5。", effect: { memory: "forged_smile", identity: -5, axes: { truth: 12 } } }
      ]
    },
    {
      id: "paystub_event", title: "没有收款人的转账", text: "ATM 屏幕显示：是否把第一份工资转给「家庭」？账户余额是你的身份完整度。",
      choices: [
        { label: "确认转账", sub: "身份 -6，获得《第一份工资单》，碎片 +1。", effect: { identity: -6, memory: "first_paycheck", fragments: 1, axes: { attach: -6 } } },
        { label: "取消并取现", sub: "生命 +6，偏向否认。", effect: { hp: 6, axes: { accept: 8 } } },
        { label: "把卡留在机器里", sub: "碎片 +3，身份 -3。", effect: { fragments: 3, identity: -3, axes: { attach: 10 } } }
      ]
    },
    {
      id: "letter_event", title: "焚化炉前的草稿", text: "半封信在火焰边缘卷曲。未烧尽的字迹写着「如果你还愿意听」。",
      choices: [
        { label: "把信抢出来", sub: "生命 -3，获得《烧了一半的信》，偏向真实。", effect: { hp: -3, memory: "burned_letter", axes: { truth: -10 } } },
        { label: "加一把柴", sub: "碎片 +2，身份 -5，偏向遗忘。", effect: { fragments: 2, identity: -5, axes: { attach: 12 } } },
        { label: "在灰烬上重写结尾", sub: "身份 +4，偏向虚构。", effect: { identity: 4, axes: { truth: 11 } } }
      ]
    },
    {
      id: "chat_event", title: "对方正在输入", text: "对话框顶部一直显示省略号。你的手指停在「删除会话」上方。",
      choices: [
        { label: "等它说完", sub: "身份 +5，意志 +2，偏向执着。", effect: { identity: 5, resolve: 2, axes: { attach: -8 } } },
        { label: "删除全部记录", sub: "获得《清空的对话框》，身份 -6。", effect: { memory: "deleted_chat", identity: -6, axes: { truth: 14, accept: 8 } } },
        { label: "发送一句「晚安」", sub: "生命 +5，偏向接受。", effect: { hp: 5, axes: { accept: -9 } } }
      ]
    },
    {
      id: "map_event", title: "被雨水泡开的地图", text: "儿时画的路线把家标在了反方向。有人用红笔在旁边写：你一直知道。",
      choices: [
        { label: "承认自己走反了", sub: "身份 +7，获得《画错的回家路线》。", effect: { identity: 7, memory: "childhood_map", axes: { accept: -10, truth: -6 } } },
        { label: "坚持地图是对的", sub: "碎片 +2，偏向否认。", effect: { fragments: 2, axes: { accept: 12 } } },
        { label: "撕掉地图继续走", sub: "生命 +3，偏向遗忘。", effect: { hp: 3, axes: { attach: 10 } } }
      ]
    },
    {
      id: "stage_event", title: "没有观众的礼堂", text: "追光灯仍然打在舞台中央。麦克风里有你的呼吸声，却没有台词。",
      choices: [
        { label: "站到灯下鞠躬", sub: "获得《追光灯下的空白》，身份 -2，意志 +2。", effect: { memory: "stage_light", identity: -2, resolve: 2, axes: { attach: -5 } } },
        { label: "关掉追光", sub: "身份 +4，偏向真实。", effect: { identity: 4, axes: { truth: -8 } } },
        { label: "在观众席坐下假装自己是别人", sub: "碎片 +2，偏向虚构。", effect: { fragments: 2, axes: { truth: 10 } } }
      ]
    },
    {
      id: "soup_event", title: "门缝里的汤气", text: "敲门声很轻。门外只有一碗汤和一句：「趁热。」你看不见人。",
      choices: [
        { label: "开门道谢", sub: "生命 +8，获得《隔壁递来的一碗汤》。", effect: { hp: 8, memory: "neighbor_soup", axes: { accept: -6 } } },
        { label: "隔着门说「不需要」", sub: "身份 -3，碎片 +2。", effect: { identity: -3, fragments: 2, axes: { accept: 8 } } },
        { label: "等汤凉了再打开", sub: "身份 +3，偏向执着。", effect: { identity: 3, axes: { attach: -7 } } }
      ]
    },
    {
      id: "watch_event", title: "停在三点的走廊钟", text: "每一层的钟都停在同一时刻。有人在广播里倒计时，却从不等到零。",
      choices: [
        { label: "把表针向前拨", sub: "生命 -4，身份 +5，获得《停在三点的表》。", effect: { hp: -4, identity: 5, memory: "broken_watch", axes: { truth: -5 } } },
        { label: "接受时间已经结束", sub: "偏向接受，生命 +4。", effect: { hp: 4, axes: { accept: -11 } } },
        { label: "把所有钟的电池取出来", sub: "碎片 +3，偏向遗忘。", effect: { fragments: 3, axes: { attach: 11 } } }
      ]
    }
  ];

  const normalEnemies = [
    { id: "nostalgia_parasite", name: "怀旧寄生体", hp: 24, min: 4, max: 7, trait: "每次攻击后，它会把你的伤口描述成一段温暖回忆。", tag: "情绪寄生" },
    { id: "faceless_classmate", name: "无面同学", hp: 28, min: 5, max: 8, trait: "它认识你的绰号，却没有任何一张脸。", tag: "被遗忘者" },
    { id: "excuse_beast", name: "解释兽：因为我太弱", hp: 31, min: 5, max: 9, trait: "生命低于一半后，攻击力上升。", tag: "自我解释" },
    { id: "blank_person", name: "空白人", hp: 26, min: 4, max: 7, trait: "它与你外形相同。每三回合会窃取 2 点身份完整度。", tag: "人格缺失" },
    { id: "apology_fog", name: "道歉的雾", hp: 30, min: 5, max: 8, trait: "它不断说对不起，却挡住所有向上的路。", tag: "未完成" },
    { id: "read_receipt", name: "已读不回之影", hp: 27, min: 4, max: 8, trait: "攻击附带动摇：下一次身份损失 +2。", tag: "关系残响" },
    { id: "wrong_map", name: "反转路线虫", hp: 29, min: 5, max: 9, trait: "它让你的防御偶尔失效。", tag: "童年误读" },
    { id: "stage_silence", name: "谢幕的静音", hp: 33, min: 6, max: 9, trait: "高伤害，但每次攻击后自身脆弱。", tag: "荣耀空洞" },
    { id: "cold_soup", name: "凉掉的善意", hp: 25, min: 3, max: 7, trait: "低伤，但会降低你的治疗效率。", tag: "日常扭曲" },
    { id: "typing_ellipsis", name: "无限省略号", hp: 32, min: 5, max: 10, trait: "回合开始时有概率跳过你的一次技能。", tag: "虚假残留" }
  ];

  const endings = {
    accept: {
      id: "accept",
      tag: "接纳结局",
      title: "完整者：带着裂缝出生",
      text: "你没有恢复全部记忆，也没有把某个版本宣布为唯一真相。出生室打开时，你仍知道自己失去过什么。疼痛没有消失，但它不再替你决定下一次人生。"
    },
    forget: {
      id: "forget",
      tag: "遗忘结局",
      title: "无瑕者：一个没有伤口的人",
      text: "塔允许你继续出生。新的你没有噩梦，没有旧名字，也不会在雨声里停下脚步。门外有人看见你时哭了，而你礼貌地点了点头。"
    },
    fiction: {
      id: "fiction",
      tag: "虚构结局",
      title: "替代人格：相信就足够真实",
      text: "你选择了一个足够完整、足够温柔的版本。它未必发生过，但它能让你继续活下去。被遗忘的你留在塔里，看着这个故事使用自己的名字离开。"
    },
    tower: {
      id: "tower",
      tag: "塔主结局",
      title: "负重者：成为下一位引路人",
      text: "你拒绝让出生室替你裁定哪些部分值得保留。你转身走回楼梯，开始替后来者记录姓名。很久以后，他们将你称为零号。"
    }
  };

  const Content = {
    MAX_FLOOR,
    FLOOR_PLAN,
    memories,
    archetypes,
    eventPool,
    normalEnemies,
    endings,
    memoryList: () => Object.values(memories),
    memoryIds: () => Object.keys(memories)
  };

  root.DeathTowerContent = Content;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = Content;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
