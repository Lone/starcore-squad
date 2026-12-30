import { SceneId } from './GameTypes';

export interface PixelArtLevelDef {
    level: number;
    sceneId: SceneId;
    name: string;
    palette: Record<string, string>;
    grid: string[];
    gridLarge?: string[];
    style?: 'gem' | 'illustration';
}

/**
 * 200 关原创满格科幻像素画库（10 大递进宇宙星域 × 20 关）
 * 1~20: 星际矿场 | 21~40: 星环天区 | 41~60: 深空实验室 | 61~80: 星际要塞 | 81~100: 流光星云 | 101~120: 双星回廊 | 121~140: 脉冲星渊 | 141~160: 失落星穹 | 161~180: 视界边缘 | 181~200: 创世奇点
 */
export const CAMPAIGN_LEVELS: PixelArtLevelDef[] = [
  {
    "level": 1,
    "sceneId": "star_mine",
    "name": "菱形晶核",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSWWWWWWSSS",
      "SSCCWWWWCCSS",
      "SCCCWWWWCCCS",
      "SCCCYYYYCCCS",
      "SSBBYYYYBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SPSSSBBSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 2,
    "sceneId": "star_mine",
    "name": "星际火箭",
    "palette": {
      "C": "#22D3EE",
      "G": "#2DD4BF",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSSSOOSSSGS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWWWWSSSS",
      "SSSOWWWWOSSS",
      "SSOOWWWWOOSS",
      "SSOSYYYYSOSS",
      "SSSSSOOSSSPS",
      "SSSSSOOSSSSS"
    ]
  },
  {
    "level": 3,
    "sceneId": "star_mine",
    "name": "Q版机甲头",
    "palette": {
      "C": "#60A5FA",
      "G": "#4ADE80",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSCCSSSPS",
      "SSSSSCCSSSSS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWSS",
      "SOWSSSSSSWOS",
      "SOWSCSSCSWOS",
      "SOWSCSSCSWOS",
      "SOWSSSSSSWOS",
      "SSWWWWWWWWSS",
      "SSWWGGGGWWSS",
      "SYSOOOOOOSSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 4,
    "sceneId": "star_mine",
    "name": "土星光环",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SPSSSSSSSSSS",
      "SSSSSSSSSSSG",
      "SSSSYYYYSSCC",
      "SSSOOOOOCCPP",
      "SSSYYYCCPWSS",
      "SSSOCCWPOSSS",
      "SSCCPPYYYSSS",
      "CCPWOOOOSSSS",
      "WPSSSSSSSSSS",
      "SSSSSSSSSSGS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 5,
    "sceneId": "star_mine",
    "name": "晶矿钻头",
    "palette": {
      "C": "#22D3EE",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSSOOOOOOSSS",
      "SSSOYYYYOSSS",
      "SSSOOOOOOSSS",
      "SCWCWCWCWCWS",
      "SSCWCWCWCWSS",
      "SSSCWCWCWSSS",
      "SSSSCWCWSSSS",
      "SSSSSCWSSSSS",
      "SSSSSWCSSSSS",
      "SSSSSCWSSSSS",
      "SSPSSSSSSSSS"
    ]
  },
  {
    "level": 6,
    "sceneId": "star_mine",
    "name": "能源电池",
    "palette": {
      "B": "#3B82F6",
      "C": "#60A5FA",
      "G": "#4ADE80",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSSWWWWSSGS",
      "SSSBBBBBBSSP",
      "SSSBSSSSBSSS",
      "SSSBGGGGBSSS",
      "SSSBGGGGBSSS",
      "SSSBCCCCBSSS",
      "SSSBCCCCBSSS",
      "SSSBYYYYBSSS",
      "SSSBYYYYBSSS",
      "SSSBBBBBBSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 7,
    "sceneId": "star_mine",
    "name": "深空雷达",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SPSSSSSSSSSS",
      "SSSSSYYSSSSS",
      "SSSSSYYSSSSS",
      "SSSSBBBBSSSS",
      "SSSSBCWBSSSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SYPPBBBBPPSS",
      "SCCCCCCCCCCS"
    ]
  },
  {
    "level": 8,
    "sceneId": "star_mine",
    "name": "双晶反应堆",
    "palette": {
      "B": "#1D4ED8",
      "C": "#22D3EE",
      "G": "#2DD4BF",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSOSOOSOSPS",
      "SSSWSWWSWSSG",
      "SOWBBBBBBWOS",
      "SSSBCCCCBSSS",
      "SOWBCYYCBWOS",
      "SOWBCYYCBWOS",
      "SSSBCCCCBSSS",
      "SOWBBBBBBWOS",
      "SSSWSWWSWSSS",
      "SSSOSOOSOSGS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 9,
    "sceneId": "star_mine",
    "name": "宇航头盔",
    "palette": {
      "C": "#60A5FA",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSOOOOOOOOSS",
      "SSWWWWWWWWSS",
      "SSSCCCCCCSSS",
      "SSSSCCCCSSSS",
      "SSSSSCCSSSSS",
      "SSSSSPPSSSSS",
      "SSSSPPPPSSSS",
      "SSSYYYYYYSSS",
      "SSYYYYYYYYSS",
      "SPOOOOOOOOSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 10,
    "sceneId": "star_mine",
    "name": "流星晶簇",
    "palette": {
      "A": "#111438",
      "B": "#FDFDFC",
      "C": "#2C6ADD",
      "D": "#050708",
      "E": "#B9CDE3",
      "F": "#9D40F1",
      "G": "#7C31C7",
      "H": "#18CBF5",
      "I": "#C373F7",
      "J": "#E4DFDF",
      "K": "#F5DE15",
      "L": "#F9A408",
      "M": "#7ADDF3",
      "N": "#1E4EBC"
    },
    "grid": [
      "AAAAAAAAAAAA",
      "AAFAAAAAAFAA",
      "AAFFAAAAFFAA",
      "AAJJJJJJJJAA",
      "AAJJCCCCCJAA",
      "AAJCCCCCCJAA",
      "AAJCCCCCCJAA",
      "AAJCCLLCCJAA",
      "AHHCCLLCCHHA",
      "AAJJJJJJJJAA",
      "AAAFFFFFFAAA",
      "AAAAAAAAAAAA"
    ],
    "gridLarge": [
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAABAAAAAAAAAMAAAAAAAAAAAA",
      "AAHMMIIIDAAAABAAAAAAAAAAAAADIIIMMMAA",
      "AKKHMFFIDAAAAAAAAAAAAAAAAAADFFFHMKKA",
      "AAHNNFFIDAAAAAAAAAAAAAAAAAADFFFNNMAA",
      "AAAAAGFFIIIDAAAAAAAAAAAADIIIFFGAAAAA",
      "AAAAAGFFFFFDAAAAAAAAAAAADFFFFFGAAAAA",
      "AAAAAGGGGGGDAAAAAAAAAAAADGGGGGGAAAAA",
      "AAAAAGJJJJJJJJJJJJJJJJJJJJJJJEGAAAAA",
      "AAAAABBEBBBBBBBBBBBBBBBBBBBBBBEAAAAA",
      "AAAAABBBBBBBBBBBBBBBBBBBBBBBBBEAAABA",
      "AAAAABBBEDDDDDDDDDDDDDDDDDDEBBEAAAAA",
      "AAAAABBBDCMMMMHNNNNNNNCCCCCEBBEAAAAA",
      "AAAAABBEDMMKNCCCCCCCKCCNCCCDBBEAAAAA",
      "AAAAABBEDMKKKCCCCCCCKCCEKKCDBBEAAAAA",
      "AAAAABBEDMCKCCCCCCCCCCCCKNNDBBEAAAAA",
      "AAAAABBEDMCCCDDCCCCCCDDCCNNDBBEAAAAA",
      "AAAAABBEDMNCCDBDCCCCDBDCCNCDBBEAAAAA",
      "AAAAABBEDMCCCBDCCCCCADBCCNNDBBEAAAAA",
      "AAAAABBEDCNCCCCCCDDCCCCCCNNDBBEAAAAA",
      "AAJAABBEDCNCCCCCCCCCCCCCCNNDBBEAAAAA",
      "AAAAABBEDCNCCCCCCDDCCCCCCNNDBBEAAAAA",
      "AAAAABBEDCNKKCCALKLLDCCKKNNDBEEAAAAA",
      "AAAAABBEDCCCCJCLKLLLLCMCCNNDBBEAAAAA",
      "AADDDDDEDMCNNNNLLLLLLNNNNCMDBDDDDDAA",
      "AAMHHHHHJDNNNNNNLLLLDNNCNNDBHHHHHHAA",
      "AAHHHHHHBBBBBBBBBBBBBBBBBBBBHHHHHHAA",
      "AACNNNNNBJJBJJJJJJJJBJBJJJJBCNNNNNAA",
      "AAAAABBBJJJJJJJJJJJJJJJJJJJBBBEAAAAA",
      "AAAAABEBBBBBBBBBBBBBBBBBBBEBBEEAAAAA",
      "AAAAAEEEEEEEEEEEEEEEEEEEEEEEEEEAAAAA",
      "AAAAAAAAFIIIIIIIIIIIIIIIIIIFAADFIFAA",
      "AAAAAAAAGFFFFFFFFFFFFFFFFBFGAADGBGAA",
      "AAHHAAAAFGGGGGGGGGGGGGGGGGGGAADFGFAA",
      "AAAAAAAAADDDDDDDDDDDDDDDDDDAAAADDDAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
    ],
    "style": "illustration"
  },
  {
    "level": 11,
    "sceneId": "star_mine",
    "name": "激光矿镐",
    "palette": {
      "B": "#1D4ED8",
      "C": "#22D3EE",
      "G": "#2DD4BF",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSPS",
      "SSSCCCCCCSSS",
      "SSCWWWWWWCSS",
      "SSCSSSSSSCSS",
      "SSCSSSSSSCSS",
      "SPPPSSSSPPPS",
      "SPYPBBBBPYPS",
      "SPYPBGGBPYPS",
      "SPYPBBBBPYPS",
      "SPPPSSSSPPPS",
      "SYSSSSSSSSSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 12,
    "sceneId": "star_mine",
    "name": "护盾发生器",
    "palette": {
      "C": "#60A5FA",
      "G": "#4ADE80",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SPSSPGGCWSSS",
      "SSSPYYYYCWSG",
      "SSSSPGGCWSSS",
      "SSSSSCWSSSSS",
      "SSSCWGGGPSSS",
      "SSCWYYYYYPSS",
      "SSCWGGGGGPSS",
      "SSSSCWYPSSSS",
      "SSSSSPCWSSSS",
      "SSSPYYYYCWGS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 13,
    "sceneId": "star_mine",
    "name": "太空补给舱",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "G": "#34D399",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SCSSSGSSSSPS",
      "SSCSSGSSSPSS",
      "SSSCSGSSPSSS",
      "SSSSCGSPSSSS",
      "SBBBBWWBBBBS",
      "SSSSSWWSSSSS",
      "SSSSPGSCSSSS",
      "SSSPSGSSCSSS",
      "SSPSSGSSSCSS",
      "SPSSSGSSSSCS",
      "SSPSSSSSSSSS"
    ]
  },
  {
    "level": 14,
    "sceneId": "star_mine",
    "name": "星核芯片",
    "palette": {
      "C": "#22D3EE",
      "G": "#2DD4BF",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSCCCCCCSGS",
      "SSCOOOOOOCSP",
      "SCOOYWYWOOCS",
      "SCOYWSSYWOCS",
      "SCOWSSSSYOCS",
      "SCPYSSSSWPCS",
      "SCPWYSSWYPCS",
      "SCPPWYWYPPCS",
      "SSCPPPPPPCSS",
      "SSSCCCCCCSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 15,
    "sceneId": "star_mine",
    "name": "采矿无人机",
    "palette": {
      "B": "#3B82F6",
      "C": "#60A5FA",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SPSSSSSSSSSS",
      "SSCCCCCCCCSS",
      "SSCCCCCCCCSS",
      "SSBBWWWWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWWWWBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SYSSSBBSSSSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 16,
    "sceneId": "star_mine",
    "name": "脉冲推进器",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSSSSSSSPS",
      "SYSSSYYSSSYG",
      "SYSSYSSYSSYS",
      "SOOOOOOOOOOS",
      "SOYYYYYYYYOS",
      "SOYCYPPYCYOS",
      "SOYYYYYYYYOS",
      "SOOOOOOOOOOS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWGS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 17,
    "sceneId": "star_mine",
    "name": "磁力机械钳",
    "palette": {
      "C": "#22D3EE",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSSSSOOSSSSS",
      "SSCCSWWSCCSS",
      "SCYCCWWCCYCS",
      "SCCCCWWCCCCS",
      "SSCCSWWSCCSS",
      "SSPPSWWSPPSS",
      "SPYPSWWSPYPS",
      "SSPPSWWSPPSS",
      "SSSPSWWSPSSS",
      "SPSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 18,
    "sceneId": "star_mine",
    "name": "双星陨石",
    "palette": {
      "C": "#60A5FA",
      "G": "#4ADE80",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSSSSSSSSGS",
      "SSSSSCCSSSSS",
      "SSSSYYYYSSSS",
      "SSSYCCCCYSSS",
      "SSOOOOPPPPSS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 19,
    "sceneId": "star_mine",
    "name": "能量棱柱",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSPS",
      "SSSSSSSSSSSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSWWWWWWWWSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SYSSSSSSSSSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 20,
    "sceneId": "star_mine",
    "name": "太阳翼阵",
    "palette": {
      "A": "#0F102E",
      "B": "#06B9FD",
      "C": "#875F1F",
      "D": "#067EEB",
      "E": "#3C9793",
      "F": "#EAC038",
      "G": "#90B46D",
      "H": "#C9901F",
      "I": "#36B9F5",
      "J": "#2FABBC",
      "K": "#9F7542",
      "L": "#BB9C62",
      "M": "#ECD986",
      "N": "#2D1B0C"
    },
    "grid": [
      "AAAAAAAAAAAA",
      "AAAAAAAAAAAA",
      "ADDAAAAAADDA",
      "AADDAAAADDAA",
      "AAADDAAADAAA",
      "AAAAAHHAAAAA",
      "AAAAAHHAAAAA",
      "AAADDAADDAAA",
      "AADDAAAADDAA",
      "ADDAAAAAADDA",
      "AAAAAAAAAAAA",
      "AAAAAAAAAAAA"
    ],
    "gridLarge": [
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAIGAAAAAAAAAAAAAAAAAAAAAAGGAAAAA",
      "AAAABBBGAAAAAAAAAAAAAAAAAAAABBBJAAAA",
      "AAMBIBBEEAAAAAAAAAAAAAAAAAAGLBBJBAAA",
      "AMIDBEJBBIAAAAAAAAAAAAAAANBBJGBDBBCA",
      "AALIEBBBBBENAAAAAAAAAAAALJIBBECBDKAA",
      "AAAHIBBBDBBBLAAAAAAAAAAGBBJDBBIKCAAA",
      "AAAACDBIDDBBKGAAAAAAAAMEBBJJBBINAAAA",
      "AAAAANEBBBJCIBBAAAAAABBEMJBBJKAAAAAA",
      "AAAAAAAEBBCEBBBKAAAAGBBDGMBBLAAAAAAA",
      "AAAAAAAALCDBBDCAKFFAAMDDBJKKAAAAAAAA",
      "AAAAAAAAACDBDCHFFBBCFHFDBDAAAAAAAAAA",
      "AAAAAAAAAANECACFCHHCFNACKAAAAAAAAAAA",
      "AAAAAAAAAAAAAAFHCNCCFHAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAHHHHNCFCCNAAAAAAAAAAAAA",
      "AAAAAAAAAAAAACCHHHHCHCNAAAAAAAAAAAAA",
      "AAAAAAAAAAAFAAMFHFFCFHAAAAAAAAAAAAAA",
      "AAAAAAAAAAGBMMHNHCCCCFFEBMAAAAAAAAAA",
      "AAAAAAAAAIBBBFNNCCCCNNEIBBMAAAAAAAAA",
      "AAAAAAAABIBBJBEAACCAAIBJIBIEAAAAAAAA",
      "AAAAAALBBBBEBBBHAAAACBBBLBBBGAAAAAAA",
      "AAAAAMBBDDBBDBCAAAAAACBJBJBJDBCAAAAA",
      "AAAALBBBEBBBECAAAAAAAANJBBEEIBBLAAAA",
      "AAAIBIBGBCBENAAAAAAAAAAAEEEIDBBILAAA",
      "AADIBDIBBBHAAAAAAAAAAAAAAHBBBDDBDGAA",
      "AAEBDJBBBMAAAAAAAAAAAAAAAAKDBBEBBLAA",
      "AAAKDBDDLAAAAAAAAAAAAAAAAAACDDDEKAAA",
      "AAAALBDCAAAAAAAAAAAAAAAAAAAACDDCAAAA",
      "AAAAACCAAAAAAAAAAAAAAAAAAAAAANCAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
    ],
    "style": "illustration"
  },
  {
    "level": 21,
    "sceneId": "cyber_city",
    "name": "等离子灯塔",
    "palette": {
      "B": "#3B82F6",
      "C": "#60A5FA",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSOOOOSSSS",
      "SCCCOOOOCCCS",
      "SCBBOYYOBBCS",
      "SCBBOYYOBBCS",
      "SCCCOOOOCCCS",
      "SSSSOOOOSSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSPSSSSSSSSS"
    ]
  },
  {
    "level": 22,
    "sceneId": "cyber_city",
    "name": "矿道信标",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGPPPPPPPPGS",
      "SSPCCCCCCPSP",
      "SSPCWWWWCPSS",
      "SSPCWWWWCPSS",
      "SSPCCCCCCPSS",
      "SSPPPPPPPPSS",
      "SSPOYOOGOPSS",
      "SSPBBBBBBPSS",
      "SSPBBBBBBPSS",
      "SSPPPPPPPPSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 23,
    "sceneId": "cyber_city",
    "name": "悬浮晶箱",
    "palette": {
      "C": "#22D3EE",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SPSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SCCCCSSCCCCS",
      "SCCCCSSCCCCS",
      "SSSWWWWWWSSS",
      "SSSWOOOOWSSS",
      "SSSWOYYOWSSS",
      "SSSWOOOOWSSS",
      "SSSWWWWWWSSS",
      "SSSPSSSSPSSS",
      "SYPSSSSSSPSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 24,
    "sceneId": "cyber_city",
    "name": "核能胶囊",
    "palette": {
      "C": "#60A5FA",
      "G": "#4ADE80",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSYYYYSSPS",
      "SYYYYYYYYYYG",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSGGGGGGGGSS",
      "SSGGGGGGGGGS",
      "CCCCCCCCCCCC"
    ]
  },
  {
    "level": 25,
    "sceneId": "cyber_city",
    "name": "星尘棱镜",
    "palette": {
      "C": "#38BDF8",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSSSSSSSSSSS",
      "SSSYYYYYYSSS",
      "SSSYCCCCYSSS",
      "SSSYCCCCYSSS",
      "SSSYYYYYYSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOYYYSS",
      "SSSSSOOSSSSS",
      "SPSSSOOWWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 26,
    "sceneId": "cyber_city",
    "name": "星轨锚点",
    "palette": {
      "B": "#1D4ED8",
      "C": "#22D3EE",
      "G": "#2DD4BF",
      "O": "#FB923C",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSSSSSSSSGS",
      "SSWWWWWWWWSS",
      "SSWCCCCCCWSS",
      "SSWCWWWCCWSS",
      "SSWCWWWCCWSS",
      "SSWCCCCCCWSS",
      "SSWCCCCCCWSS",
      "SSWOOOOOOWSS",
      "SSWOOOOOOWSS",
      "SSSBBBBBBSPS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 27,
    "sceneId": "cyber_city",
    "name": "量子储罐",
    "palette": {
      "C": "#60A5FA",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSPS",
      "SSSSOOOOSSSS",
      "SSSOOCCOOSSS",
      "SSOSSCCSSOSS",
      "SOOSSCCSSOOS",
      "SOPPPYYPPPOS",
      "SOPPPYYPPPOS",
      "SOOSSCCSSOOS",
      "SSOSSCCSSOSS",
      "SSSOOCCOOSSS",
      "SYSSOOOOSSSS",
      "SSYSSSSSSSSS"
    ]
  },
  {
    "level": 28,
    "sceneId": "cyber_city",
    "name": "晶脉枢纽",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A855F7",
      "S": "#13183A",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SPSSOOOOSSSS",
      "SSSWWWWWWSSG",
      "SSSWGGGGWSSS",
      "SSSWCCCCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCCCCWSSS",
      "SSSWGGGGWSSS",
      "SSSWWWWWWSSS",
      "SSSSOOOOSSGS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 29,
    "sceneId": "cyber_city",
    "name": "护卫机甲",
    "palette": {
      "B": "#1D4ED8",
      "C": "#22D3EE",
      "P": "#C084FC",
      "S": "#17143A",
      "W": "#F8FAFC",
      "Y": "#FACC15"
    },
    "grid": [
      "SYSSSSSSSSYS",
      "SSBBBBBBBBSS",
      "SSBPPPPPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPPPPPBSS",
      "SSBCCCCCCBSS",
      "SSBCWWWWCBSS",
      "SSBCWWWWCBSS",
      "SSBCCCCCCBSS",
      "SSBBBBBBBBSS",
      "SSPSSSSSSSSS"
    ]
  },
  {
    "level": 30,
    "sceneId": "cyber_city",
    "name": "星际采矿舰",
    "palette": {
      "C": "#60A5FA",
      "G": "#4ADE80",
      "O": "#F97316",
      "P": "#E879F9",
      "S": "#111C38",
      "W": "#EFF6FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SGSSSWWSSSGS",
      "SSSSSWWSSSSP",
      "SSSCCCCCCSSS",
      "SSSCOOOOCSSS",
      "SPPPOYYOPPPS",
      "SPPPOYYOPPPS",
      "SPPPOOOOPPPS",
      "SSSCCCCCCSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 31,
    "sceneId": "cyber_city",
    "name": "深钻机甲",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "S": "#111834",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWCCWSSSS",
      "SSSWCCCCWSSS",
      "SSSCBCCBCSSS",
      "SSWCBCCBCWSS",
      "SSCCBBBBCCSS",
      "SSCCBCCBCCSS",
      "SWCCCCCCCCWS",
      "SCBBBBBBBBCS",
      "SCCYYCCYYCCS",
      "SCCCCCCCCCCS",
      "SSWSSWWSSWSS"
    ]
  },
  {
    "level": 32,
    "sceneId": "cyber_city",
    "name": "矿轨车厢",
    "palette": {
      "G": "#34D399",
      "P": "#A855F7",
      "S": "#141630",
      "W": "#ECFDF5",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSPPSSPPSSS",
      "SSPWWPPWWPSS",
      "SGGGGGGGGGGS",
      "SGYWWYYWWYGS",
      "SGYYYYYYYYGS",
      "SGGGGGGGGGGS",
      "SSGGGGGGGGSS",
      "SSWSSWWSSWSS",
      "SSWWWSSWWWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 33,
    "sceneId": "cyber_city",
    "name": "等离子镐",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB923C",
      "R": "#F43F5E",
      "S": "#161B38",
      "W": "#FEF3C7"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWCCCCCCWSS",
      "SWCRRRRRRCWS",
      "SCRSSOOSSRCS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSRRSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 34,
    "sceneId": "cyber_city",
    "name": "晶簇原矿",
    "palette": {
      "B": "#3B82F6",
      "C": "#22D3EE",
      "G": "#4ADE80",
      "S": "#0F172A",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWGGWSSSS",
      "SSWSWGGWSWSS",
      "SWGSGCCGSGWS",
      "SGCWGCCGWCGS",
      "SGCGCCCCGCGS",
      "SGGCBBBBCGGS",
      "SGCCBWWBCCGS",
      "SSGGCCCCGGSS",
      "SSGGGGGGGGSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 35,
    "sceneId": "cyber_city",
    "name": "聚变矿灯",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "S": "#111834",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSWWWWWWSSS",
      "SSSCCCCCCSSS",
      "SSCWYYYYWCSS",
      "SSCYWWWWYCSS",
      "SSCYWWWWYCSS",
      "SSCYYYYYYCSS",
      "SSCCCCCCCCSS",
      "SSSBBBBBBSSS",
      "SSWCCCCCCWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 36,
    "sceneId": "cyber_city",
    "name": "星核金库",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "S": "#141630",
      "W": "#ECFDF5",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SCCCCCCCCCCS",
      "SCWWWWWWWWCS",
      "SCWGGGGGGWCS",
      "SCWGYYYYGWCS",
      "SCWGYWWYGWCS",
      "SCWGYYYYGWCS",
      "SCWGGGGGGWCS",
      "SCWWWWWWWWCS",
      "SCCCCCCCCCCS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 37,
    "sceneId": "cyber_city",
    "name": "矿脉罗盘",
    "palette": {
      "C": "#38BDF8",
      "R": "#F43F5E",
      "S": "#161B38",
      "W": "#FEF3C7",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSWWYYWWSSS",
      "SSWYCCCCYWSS",
      "SWYCRWWRCYWS",
      "SWYCWRRWCYWS",
      "WYCRWWWWRCYW",
      "WYCWRWWRWCYW",
      "SWYCWRRWCYWS",
      "SWYCRWWRCYWS",
      "SSWYCCCCYWSS",
      "SSSWWYYWWSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 38,
    "sceneId": "cyber_city",
    "name": "涡轮钻头",
    "palette": {
      "C": "#22D3EE",
      "G": "#4ADE80",
      "O": "#F59E0B",
      "S": "#0F172A",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSWSSOOSSWSS",
      "SWOSSOOSSOWS",
      "SOGOOOOOOGOS",
      "SSOGGGGGGOSS",
      "WOOGCWWCGOOW",
      "WOOGCWWCGOOW",
      "SSOGGGGGGOSS",
      "SOGOOOOOOGOS",
      "SWOSSOOSSOWS",
      "SSWSSOOSSWSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 39,
    "sceneId": "cyber_city",
    "name": "采掘信标",
    "palette": {
      "B": "#2563EB",
      "C": "#38BDF8",
      "O": "#F97316",
      "S": "#111834",
      "W": "#F0F9FF"
    },
    "grid": [
      "SSSSSBBSSSSS",
      "SSSSBWWBSSSS",
      "SSSBWWWWBSSS",
      "SSWSOOOOSWSS",
      "SSSWOCCOWSSS",
      "SSSSOCCOSSSS",
      "SSSSOOOOSSSS",
      "SSSOWWWWOSSS",
      "SSOOCCCCOOSS",
      "SOOCCCCCCOOS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 40,
    "sceneId": "cyber_city",
    "name": "矿舱空投",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "S": "#141630",
      "W": "#ECFDF5",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWCCCCWWSS",
      "SWCCGGGGCCWS",
      "SCGGWWWWGGCS",
      "SCGWYYYYWGCS",
      "SCGWYYYYWGCS",
      "SCGGWWWWGGCS",
      "SCCCCCCCCCCS",
      "SCGGGGGGGGCS",
      "SWCCCCCCCCWS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 41,
    "sceneId": "deep_lab",
    "name": "裂隙护盾",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB923C",
      "S": "#161B38",
      "W": "#FEF3C7",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SOOOOOOOOOOS",
      "SOWWWWWWWWOS",
      "SOWYYYYYYWOS",
      "SOWYCCCCYWOS",
      "SOWYCWWCYWOS",
      "SOWYCCCCYWOS",
      "SSOWYYYYWOSS",
      "SSOWYYYYWOSS",
      "SSSOWYYWOSSS",
      "SSSSOWWOSSSS",
      "SSSSSOOSSSSS"
    ]
  },
  {
    "level": 42,
    "sceneId": "deep_lab",
    "name": "掘进炮塔",
    "palette": {
      "B": "#3B82F6",
      "G": "#4ADE80",
      "O": "#F59E0B",
      "S": "#0F172A",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSBWWBSSSS",
      "SSSBBWWBBSSS",
      "SSWBOOOOBWSS",
      "SBBOGGGGOBBS",
      "SBBOGWWGOBBS",
      "SBWBBBBBBWBS",
      "SBBOOOOOOBBS",
      "SWWWWWWWWWWS",
      "SBBBBBBBBBBS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 43,
    "sceneId": "deep_lab",
    "name": "深井闸门",
    "palette": {
      "C": "#38BDF8",
      "O": "#F97316",
      "S": "#111834",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWOOOOOOWYS",
      "SYWSSCCSSWYS",
      "SYWSSSSSSWYS",
      "SYWSSSSSSWYS",
      "SYWSSSSSSWYS",
      "SYWSSSSSSWYS",
      "SYYSSSSSSYYS",
      "SYYSSSSSSYYS",
      "SWWWSSSSWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 44,
    "sceneId": "deep_lab",
    "name": "岩层爆破",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "P": "#A855F7",
      "S": "#141630",
      "W": "#ECFDF5"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSWGGWSSSS",
      "SSSSPWWPSSSS",
      "SSSSPWWPSSSS",
      "SSSPPCCPPSSS",
      "SSWPCCCCPWSS",
      "SPPPCGGCPPPS",
      "SPCCCGGCCCPS",
      "SPPPPPPPPPPS",
      "SWPCCPPCCPWS",
      "SPPSSPPSSPPS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 45,
    "sceneId": "deep_lab",
    "name": "矿石货舰",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB923C",
      "S": "#161B38",
      "W": "#FEF3C7",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWOOWSSSS",
      "SSSSOOOOSSSS",
      "SSSWOYYOWSSS",
      "SSWOYCCYOWSS",
      "SWOYYWWYYOWS",
      "SOOYYYYYYOOS",
      "SOYOOOOOOYOS",
      "SOOOCCCCOOOS",
      "SSWOWWWWOWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 46,
    "sceneId": "deep_lab",
    "name": "矿工头盔",
    "palette": {
      "B": "#3B82F6",
      "C": "#22D3EE",
      "O": "#F59E0B",
      "S": "#0F172A",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWCCCCWWSS",
      "SWCCCCCCCCWS",
      "SCCBBBBBBCCS",
      "SCWOOOOOOWCS",
      "SCWBBBBBBWCS",
      "SCCCCCCCCCCS",
      "SSCWWWWWWCSS",
      "SSCWOOOOWCSS",
      "SSSCWWWWCSSS",
      "SSSSWWWWSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 47,
    "sceneId": "deep_lab",
    "name": "晶刃铲具",
    "palette": {
      "B": "#2563EB",
      "O": "#F97316",
      "S": "#111834",
      "W": "#F0F9FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSSWBBWSSSS",
      "SSSSWBBWSSSS",
      "SSSSWBBWSSSS",
      "SSSSWBBWSSSS",
      "SSSSWBBWSSSS",
      "SSYYYYYYYYSS",
      "SSWOOWWOOWSS",
      "SSSSBYYBSSSS",
      "SSSSBYYBSSSS",
      "SSSSOOOOSSSS"
    ]
  },
  {
    "level": 48,
    "sceneId": "deep_lab",
    "name": "重型掘步",
    "palette": {
      "C": "#2DD4BF",
      "P": "#A855F7",
      "S": "#141630",
      "W": "#ECFDF5",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSYYYYYYYYSS",
      "SYWWWWWWWWYS",
      "SYWCCCCCCWYS",
      "SYYPPPPPPYYS",
      "SWYYYYYYYYWS",
      "SSYYYYYYYYSS",
      "SSYSSYYSSYSS",
      "SYYSSSSSSYYS",
      "SYPSSSSSSPYS",
      "SWWSSSSSSWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 49,
    "sceneId": "deep_lab",
    "name": "探测无人机",
    "palette": {
      "O": "#FB923C",
      "R": "#F43F5E",
      "S": "#161B38",
      "W": "#FEF3C7",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SWWSSWWSSWWS",
      "WRRSWRRWSRRW",
      "SROWROORWORS",
      "SSRWYYYYWRSS",
      "SSRWYWWYWRSS",
      "SSROOOOOORSS",
      "SWRSSRRSSRWS",
      "SRSSSSSSSSRS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 50,
    "sceneId": "deep_lab",
    "name": "轨道矿星",
    "palette": {
      "B": "#3B82F6",
      "C": "#22D3EE",
      "O": "#F59E0B",
      "S": "#0F172A",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWCCWSSSS",
      "CCCSCBBCSCCC",
      "CBCWCBBCWCBC",
      "CCCBOOOOBCCC",
      "CBCWCBBCWCBC",
      "CCCSCBBCSCCC",
      "SSSSWCCWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 51,
    "sceneId": "deep_lab",
    "name": "霓虹摩天塔",
    "palette": {
      "B": "#7C3AED",
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSOSOOSOSYS",
      "SSSWSWWSWSSP",
      "SOWBBBBBBWOS",
      "SSSBCCCCBSSS",
      "SOWBCYYCBWOS",
      "SOWBCYYCBWOS",
      "SSSBCCCCBSSS",
      "SOWBBBBBBWOS",
      "SSSWSWWSWSSS",
      "SSSOSOOSOSSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 52,
    "sceneId": "deep_lab",
    "name": "全息芯片",
    "palette": {
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSOOOOOOOOSS",
      "SSWWWWWWWWSS",
      "SSSCCCCCCSSS",
      "SSSSCCCCSSSS",
      "SSSSSCCSSSSS",
      "SSSSSPPSSSSS",
      "SSSSPPPPSSSS",
      "SSSYYYYYYSSS",
      "SSYYYYYYYYSS",
      "SGOOOOOOOOSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 53,
    "sceneId": "deep_lab",
    "name": "量子光剑",
    "palette": {
      "B": "#4F46E5",
      "C": "#06B6D4",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSPSSSSSSPPS",
      "SSPPSSSSPPSY",
      "SSWWWWWWWWSS",
      "SSWBBBBBBWSS",
      "SSWBYBBYBWSS",
      "SSWBYBBYBWSS",
      "SSWBBOOBBWSS",
      "SCCWWWWWWCCS",
      "SSWWWWWWWWSS",
      "SSSPPPPPPSYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 54,
    "sceneId": "deep_lab",
    "name": "飞行摩托",
    "palette": {
      "B": "#7C3AED",
      "C": "#22D3EE",
      "G": "#34D399",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSCCCCCCSSS",
      "SSCWWWWWWCSS",
      "SSCSSSSSSCSS",
      "SSCSSSSSSCSS",
      "SPPPSSSSPPPS",
      "SPYPBBBBPYPS",
      "SPYPBGGBPYPS",
      "SPYPBBBBPYPS",
      "SPPPSSSSPPPS",
      "SPSSSSSSSSSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 55,
    "sceneId": "deep_lab",
    "name": "赛博耳机",
    "palette": {
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSPGGCWSYS",
      "SSSPYYYYCWSS",
      "SSSSPGGCWSSS",
      "SSSSSCWSSSSS",
      "SSSCWGGGPSSS",
      "SSCWYYYYYPSS",
      "SSCWGGGGGPSS",
      "SSSSCWYPSSSS",
      "SSSSSPCWSSSS",
      "SSSPYYYYCWPS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 56,
    "sceneId": "deep_lab",
    "name": "霓虹电子猫",
    "palette": {
      "B": "#4F46E5",
      "C": "#06B6D4",
      "G": "#10B981",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SCSSSGSSSSPS",
      "SSCSSGSSSPSS",
      "SSSCSGSSPSSS",
      "SSSSCGSPSSSS",
      "SBBBBWWBBBBS",
      "SSSSSWWSSSSS",
      "SSSSPGSCSSSS",
      "SSSPSGSSCSSS",
      "SSPSSGSSSCSS",
      "SPSSSGSSSSCS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 57,
    "sceneId": "deep_lab",
    "name": "VR全息镜",
    "palette": {
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SPSCCCCCCSSS",
      "SSCOOOOOOCSY",
      "SCOOYWYWOOCS",
      "SCOYWSSYWOCS",
      "SCOWSSSSYOCS",
      "SCPYSSSSWPCS",
      "SCPWYSSWYPCS",
      "SCPPWYWYPPCS",
      "SSCPPPPPPCSS",
      "SSSCCCCCCSYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 58,
    "sceneId": "deep_lab",
    "name": "磁浮快车",
    "palette": {
      "B": "#6D28D9",
      "C": "#38BDF8",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSCCCCCCCCSS",
      "SSCCCCCCCCSS",
      "SSBBWWWWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWWWWBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SSSSSBBSSSSS",
      "CCPSSSSSSSCC"
    ]
  },
  {
    "level": 59,
    "sceneId": "deep_lab",
    "name": "复古街机",
    "palette": {
      "C": "#06B6D4",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSSSSSSSYS",
      "SYSSSYYSSSYP",
      "SYSSYSSYSSYS",
      "SOOOOOOOOOOS",
      "SOYYYYYYYYOS",
      "SOYCYPPYCYOS",
      "SOYYYYYYYYOS",
      "SOOOOOOOOOOS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 60,
    "sceneId": "deep_lab",
    "name": "数据魔方",
    "palette": {
      "C": "#22D3EE",
      "G": "#34D399",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSOOSSSSS",
      "SSCCSWWSCCSS",
      "SCYCCWWCCYCS",
      "SCCCCWWCCCCS",
      "SSCCSWWSCCSS",
      "SSPPSWWSPPSS",
      "SPYPSWWSPYPS",
      "SSPPSWWSPPSS",
      "SSSPSWWSPSSS",
      "SGSSSSSSSSSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 61,
    "sceneId": "star_fortress",
    "name": "量子腕表",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSPS",
      "SSSSSCCSSSSY",
      "SSSSYYYYSSSS",
      "SSSYCCCCYSSS",
      "SSOOOOPPPPSS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 62,
    "sceneId": "star_fortress",
    "name": "霓虹无人机",
    "palette": {
      "C": "#06B6D4",
      "G": "#10B981",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSWWWWWWWWSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SPSSSSSSSSSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 63,
    "sceneId": "star_fortress",
    "name": "悬浮滑板",
    "palette": {
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSSSYYOSYS",
      "SSSSSYYOSSSS",
      "SSSSYYOSSSSS",
      "SSSYYOSSSSSS",
      "SSSYYWWYYOSS",
      "SSSSYWWYYOSS",
      "SSSSSSYYOSSS",
      "SSSSSYYOSSSS",
      "SSSSYYOSSSSS",
      "SSSYYOSSSSPS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 64,
    "sceneId": "star_fortress",
    "name": "AI中枢脑",
    "palette": {
      "B": "#6D28D9",
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSOOOOSSSS",
      "SCCCOOOOCCCS",
      "SCBBOYYOBBCS",
      "SCBBOYYOBBCS",
      "SCCCOOOOCCCS",
      "SSSSOOOOSSSS",
      "SSSSSWWSSSSS",
      "SGSSSWWSSSSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 65,
    "sceneId": "star_fortress",
    "name": "电音吉他",
    "palette": {
      "B": "#4F46E5",
      "C": "#06B6D4",
      "G": "#10B981",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SPPPPPPPPPSS",
      "SSPCCCCCCPSY",
      "SSPCWWWWCPSS",
      "SSPCWWWWCPSS",
      "SSPCCCCCCPSS",
      "SSPPPPPPPPSS",
      "SSPOYOOGOPSS",
      "SSPBBBBBBPSS",
      "SSPBBBBBBPSS",
      "SSPPPPPPPPYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 66,
    "sceneId": "star_fortress",
    "name": "全息基站",
    "palette": {
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSSS",
      "SCCCCSSCCCCS",
      "SCCCCSSCCCCS",
      "SSSWWWWWWSSS",
      "SSSWOOOOWSSS",
      "SSSWOYYOWSSS",
      "SSSWOOOOWSSS",
      "SSSWWWWWWSSS",
      "SSSPSSSSPSSS",
      "SSPSSSSSSPSS",
      "CCPSSSSSSSCC"
    ]
  },
  {
    "level": 67,
    "sceneId": "star_fortress",
    "name": "机械蝴蝶",
    "palette": {
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSYYYYSSYS",
      "SYYYYYYYYYYP",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSGGGGGGGGSS",
      "SSGGGGGGGGSS",
      "CCCCCCCCCCCC"
    ]
  },
  {
    "level": 68,
    "sceneId": "star_fortress",
    "name": "赛博闪电",
    "palette": {
      "C": "#06B6D4",
      "G": "#10B981",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSSS",
      "SSSYYYYYYSSS",
      "SSSYCCCCYSSS",
      "SSSYCCCCYSSS",
      "SSSYYYYYYSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOYYYSS",
      "SSSSSOOSSSSS",
      "SGSSSOOWWSSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 69,
    "sceneId": "star_fortress",
    "name": "能量特饮杯",
    "palette": {
      "B": "#7C3AED",
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSPS",
      "SSWWWWWWWWSY",
      "SSWCCCCCCWSS",
      "SSWCWWWCCWSS",
      "SSWCWWWCCWSS",
      "SSWCCCCCCWSS",
      "SSWCCCCCCWSS",
      "SSWOOOOOOWSS",
      "SSWOOOOOOWSS",
      "SSSBBBBBBSYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 70,
    "sceneId": "star_fortress",
    "name": "机械键盘",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSOOOOSSSS",
      "SSSOOCCOOSSS",
      "SSOSSCCSSOSS",
      "SOOSSCCSSOOS",
      "SOPPPYYPPPOS",
      "SOPPPYYPPPOS",
      "SOOSSCCSSOOS",
      "SSOSSCCSSOSS",
      "SSSOOCCOOSSS",
      "SPSSOOOOSSSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 71,
    "sceneId": "star_fortress",
    "name": "脉冲音箱",
    "palette": {
      "C": "#06B6D4",
      "G": "#10B981",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSOOOOSSYS",
      "SSSWWWWWWSSS",
      "SSSWGGGGWSSS",
      "SSSWCCCCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCCCCWSSS",
      "SSSWGGGGWSSS",
      "SSSWWWWWWSSS",
      "SSSSOOOOSSPS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 72,
    "sceneId": "star_fortress",
    "name": "霓虹金字塔",
    "palette": {
      "B": "#7C3AED",
      "C": "#22D3EE",
      "G": "#34D399",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSBBBBBBBBSS",
      "SSBPPPPPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPPPPPBSS",
      "SSBCCCCCCBSS",
      "SSBCWWWWCBSS",
      "SSBCWWWWCBSS",
      "SSBCCCCCCBSS",
      "SGBBBBBBBBSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 73,
    "sceneId": "star_fortress",
    "name": "全息皇冠",
    "palette": {
      "C": "#38BDF8",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SPSSSWWSSSSS",
      "SSSSSWWSSSSY",
      "SSSCCCCCCSSS",
      "SSSCOOOOCSSS",
      "SPPPOYYOPPPS",
      "SPPPOYYOPPPS",
      "SPPPOOOOPPPS",
      "SSSCCCCCCSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 74,
    "sceneId": "star_fortress",
    "name": "赛博通行卡",
    "palette": {
      "B": "#4F46E5",
      "C": "#06B6D4",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSWWWWWWSSS",
      "SSCCWWWWCCSS",
      "SCCCWWWWCCCS",
      "SCCCYYYYCCCS",
      "SSBBYYYYBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SSSSSBBSSSSS",
      "CCPSSSSSSSCC"
    ]
  },
  {
    "level": 75,
    "sceneId": "star_fortress",
    "name": "机械蜻蜓",
    "palette": {
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSSOOSSSYS",
      "SSSSOOOOSSSP",
      "SSSSWWWWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWWWWSSSS",
      "SSSOWWWWOSSS",
      "SSOOWWWWOOSS",
      "SSOSYYYYSOSS",
      "SSSSSOOSSSSS",
      "CCSSSOOSSSCC"
    ]
  },
  {
    "level": 76,
    "sceneId": "star_fortress",
    "name": "霓虹双塔",
    "palette": {
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "O": "#FB7185",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC"
    },
    "grid": [
      "PPSSSCCSSSPP",
      "SSSSSCCSSSSS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWSS",
      "SOWSSSSSSWOS",
      "SOWSCSSCSWOS",
      "SOWSCSSCSWOS",
      "SOWSSSSSSWOS",
      "SSWWWWWWWWSS",
      "SSWWGGGGWWSS",
      "SGSOOOOOOSSS",
      "CCGSSSSSSSCC"
    ]
  },
  {
    "level": 77,
    "sceneId": "star_fortress",
    "name": "量子充电桩",
    "palette": {
      "C": "#06B6D4",
      "O": "#EC4899",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSSSSSSPS",
      "SSSSSSSSSSSY",
      "SSSSYYYYSSCC",
      "SSSOOOOOCCPP",
      "SSSYYYCCPWSS",
      "SSSOCCWPOSSS",
      "SSCCPPYYYSSS",
      "CCPWOOOOSSSS",
      "WPSSSSSSSSSS",
      "SSSSSSSSSSYS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 78,
    "sceneId": "star_fortress",
    "name": "全息黑胶",
    "palette": {
      "C": "#22D3EE",
      "O": "#F43F5E",
      "P": "#E879F9",
      "S": "#1A0F36",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSOOOOOOSSS",
      "SSSOYYYYOSSS",
      "SSSOOOOOOSSS",
      "SCWCWCWCWCWS",
      "SSCWCWCWCWSS",
      "SSSCWCWCWSSS",
      "SSSSCWCWSSSS",
      "SSSSSCWSSSSS",
      "SSSSSWCSSSSS",
      "SPSSSCWSSSSS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 79,
    "sceneId": "star_fortress",
    "name": "赛博面具",
    "palette": {
      "B": "#6D28D9",
      "C": "#38BDF8",
      "G": "#2DD4BF",
      "P": "#D946EF",
      "S": "#141033",
      "W": "#F8FAFC",
      "Y": "#FDE047"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SYSSWWWWSSYS",
      "SSSBBBBBBSSS",
      "SSSBSSSSBSSS",
      "SSSBGGGGBSSS",
      "SSSBGGGGBSSS",
      "SSSBCCCCBSSS",
      "SSSBCCCCBSSS",
      "SSSBYYYYBSSS",
      "SSSBYYYYBSSS",
      "SSSBBBBBBSPS",
      "CCSSSSSSSSCC"
    ]
  },
  {
    "level": 80,
    "sceneId": "star_fortress",
    "name": "天际指挥塔",
    "palette": {
      "B": "#4F46E5",
      "C": "#06B6D4",
      "G": "#10B981",
      "P": "#A855F7",
      "S": "#1D1138",
      "W": "#FAF5FF",
      "Y": "#FBBF24"
    },
    "grid": [
      "PPSSSSSSSSPP",
      "SSSSSYYSSSSS",
      "SSSSSYYSSSSS",
      "SSSSBBBBSSSS",
      "SSSSBCWBSSSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SGPPBBBBPPSS",
      "CCCCCCCCCCCC"
    ]
  },
  {
    "level": 81,
    "sceneId": "luminous_nebula",
    "name": "悬浮摩托",
    "palette": {
      "C": "#22D3EE",
      "P": "#C084FC",
      "R": "#F472B6",
      "S": "#181036",
      "W": "#FAF5FF"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSWWWWSSSS",
      "SSSWPPPPWSSS",
      "SSWPCCCCPWSS",
      "SPPCRRRRCPPS",
      "WPCCWWWWCCPW",
      "WCCPPPPPPCCW",
      "SPWSSPPSSWPS",
      "SWWSWWWWSWWS",
      "SPWSPWWPSWPS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 82,
    "sceneId": "luminous_nebula",
    "name": "霓虹街机",
    "palette": {
      "G": "#34D399",
      "P": "#A855F7",
      "R": "#FB7185",
      "S": "#120F2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SPPPPPPPPPPS",
      "SPWWWWWWWWPS",
      "SPWGGGGGGWPS",
      "SPWGRRRRGWPS",
      "SPWGGGGGGWPS",
      "SPPPPPPPPPPS",
      "SPGRGWWGRGPS",
      "SPPPPPPPPPPS",
      "SPWSSWWSSWPS",
      "SPPPPPPPPPPS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 83,
    "sceneId": "luminous_nebula",
    "name": "超频芯片",
    "palette": {
      "O": "#FB923C",
      "R": "#E879F9",
      "S": "#1E123B",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "SSWSWSSWSWSS",
      "SOOOOOOOOOOS",
      "WOWWWWWWWWOW",
      "SOWYYYYYYWOS",
      "WOWYRRRRYWOW",
      "SOWYRWWRYWOS",
      "WOWYRRRRYWOW",
      "SOWYYYYYYWOS",
      "WOWWWWWWWWOW",
      "SOOOOOOOOOOS",
      "SSWSWSSWSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 84,
    "sceneId": "luminous_nebula",
    "name": "电弧闪电",
    "palette": {
      "C": "#06B6D4",
      "G": "#4ADE80",
      "P": "#8B5CF6",
      "S": "#101633",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSWGGGGWSSS",
      "SSWGCCCCGWSS",
      "SGGCPPPPCGGS",
      "SGGCPWWPCGGS",
      "SSWGGGGGGWSS",
      "SSSWGGGGWSSS",
      "SSSGCCCCGSSS",
      "SSSSGCCGSSSS",
      "SSSSWGGWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 85,
    "sceneId": "luminous_nebula",
    "name": "赛博飞翼",
    "palette": {
      "C": "#22D3EE",
      "P": "#C084FC",
      "R": "#F472B6",
      "S": "#181036",
      "W": "#FAF5FF"
    },
    "grid": [
      "SSSSSRRSSSSS",
      "SSSSWWWWSSSS",
      "WSSSPPPPSSSW",
      "WPSWPCCPWSPW",
      "WPPPCCCCPPPW",
      "SPCCCRRCCCPS",
      "SPPPCCCCPPPS",
      "SSWPPPPPPWSS",
      "SSSWPPPPWSSS",
      "SSSSWPPWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 86,
    "sceneId": "luminous_nebula",
    "name": "全息皇冠·86",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "P": "#A855F7",
      "S": "#120F2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSSGGSSSSS",
      "SWSSWWWWSSWS",
      "SCSWCCCCWSCS",
      "SCWCPCCPCWCS",
      "SCCPGPPGPCCS",
      "SCPPGPPGPPCS",
      "SCCCCCCCCCCS",
      "SCWWWWWWWWCS",
      "SCCCCCCCCCCS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 87,
    "sceneId": "luminous_nebula",
    "name": "脉冲晶棱",
    "palette": {
      "C": "#2DD4BF",
      "O": "#FB923C",
      "S": "#1E123B",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWCCWSSSS",
      "SSSWCOOCWSSS",
      "SSWCOWWOCWSS",
      "SWCOWYYWOCWS",
      "SCOWYWWYWOCS",
      "SCOWYWWYWOCS",
      "SWCOWYYWOCWS",
      "SSWCOWWOCWSS",
      "SSSWCOOCWSSS",
      "SSSSWCCWSSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 88,
    "sceneId": "luminous_nebula",
    "name": "幻光核心",
    "palette": {
      "C": "#06B6D4",
      "G": "#4ADE80",
      "R": "#EC4899",
      "S": "#101633",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWRRRRRRWSS",
      "SWRGGGGGGRWS",
      "SWRGCCCCGRWS",
      "SRGCWWWWCGRS",
      "SRGCCCCCCGRS",
      "SWRGGGGGGRWS",
      "SSWRRRRRRWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 89,
    "sceneId": "luminous_nebula",
    "name": "数据双链",
    "palette": {
      "C": "#22D3EE",
      "S": "#181036",
      "W": "#FAF5FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSWSSWWSSWSS",
      "SWYSWYYWSYWS",
      "SSYWYSSYWYSS",
      "SSSCCSSCCSSS",
      "SSYWYSSYWYSS",
      "SWYSWYYWSYWS",
      "SWYSWYYWSYWS",
      "SSYWYSSYWYSS",
      "SSSCCSSCCSSS",
      "SSYWYSSYWYSS",
      "SWYSWYYWSYWS",
      "SSWSSWWSSWSS"
    ]
  },
  {
    "level": 90,
    "sceneId": "luminous_nebula",
    "name": "霓虹药瓶",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "P": "#A855F7",
      "S": "#120F2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSCCCCSSSS",
      "SSSSCWWCSSSS",
      "SSSSCWWCSSSS",
      "SSSWCCCCWSSS",
      "SSWCPPPPCWSS",
      "SWCPGGGGPCWS",
      "SCPGWWWWGPCS",
      "SCPPGGGGPPCS",
      "SCCCCCCCCCCS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 91,
    "sceneId": "luminous_nebula",
    "name": "光波棱镜",
    "palette": {
      "C": "#2DD4BF",
      "O": "#FB923C",
      "R": "#E879F9",
      "S": "#1E123B",
      "W": "#FDF4FF"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWRRWSSSS",
      "SSSWRCCRWSSS",
      "SSWRWCCWRWSS",
      "SWRWOOOOWRWS",
      "SRWOWWWWOWRS",
      "SRCCOOOOCCRS",
      "SWRRRRRRRRWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 92,
    "sceneId": "luminous_nebula",
    "name": "幻影机车",
    "palette": {
      "G": "#4ADE80",
      "P": "#8B5CF6",
      "R": "#EC4899",
      "S": "#101633",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSWWWWSSSS",
      "SSSWPPPPWSSS",
      "SSWPRRRRPWSS",
      "SPPRGGGGRPPS",
      "WPRRWWWWRRPW",
      "WRRPPPPPPRRW",
      "SPWSSPPSSWPS",
      "SWWSWWWWSWWS",
      "SPWSPWWPSWPS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 93,
    "sceneId": "luminous_nebula",
    "name": "全息传送",
    "palette": {
      "P": "#C084FC",
      "R": "#F472B6",
      "S": "#181036",
      "W": "#FAF5FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSWWWWWWWWSS",
      "SWRRRRRRRRWS",
      "WRYYYYYYYYRW",
      "WRYPPPPPPYRW",
      "WRYPSSSSPYRW",
      "WRYPSSSSPYRW",
      "WRYPSSSSPYRW",
      "WRYPPPPPPYRW",
      "WRYYYYYYYYRW",
      "SWRRRRRRRRWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 94,
    "sceneId": "luminous_nebula",
    "name": "秘钥终端",
    "palette": {
      "C": "#38BDF8",
      "P": "#A855F7",
      "R": "#FB7185",
      "S": "#120F2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWRRRRRRWSS",
      "SSWRPPPPRWSS",
      "SSWRRRRRRWSS",
      "SSSWWWWWWSSS",
      "SSSSWRRWSSSS",
      "SSSSWRRWSSSS",
      "SSSSRCCRSSSS",
      "SSSSWRRWSSSS",
      "SSSSRCCRSSSS",
      "SSSSWSSWSSSS"
    ]
  },
  {
    "level": 95,
    "sceneId": "luminous_nebula",
    "name": "赛博勋章",
    "palette": {
      "C": "#2DD4BF",
      "O": "#FB923C",
      "R": "#E879F9",
      "S": "#1E123B",
      "W": "#FDF4FF"
    },
    "grid": [
      "SSWRRWWRRWSS",
      "SSRCCRRCCRSS",
      "SSSWWSSWWSSS",
      "SSRRRRRRRRSS",
      "SRWCCCCCCWRS",
      "SRWOOOOOOWRS",
      "SRWOWWWWOWRS",
      "SRWCCCCCCWRS",
      "SSRRRRRRRRSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 96,
    "sceneId": "luminous_nebula",
    "name": "天际机翼",
    "palette": {
      "C": "#06B6D4",
      "P": "#8B5CF6",
      "R": "#EC4899",
      "S": "#101633",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSRRSSSSS",
      "SSSSWWWWSSSS",
      "WSSSCCCCSSSW",
      "WCSWCPPCWSCW",
      "WCCCPPPPCCCW",
      "SCPPPRRPPPCS",
      "SCCCPPPPCCCS",
      "SSWCCCCCCWSS",
      "SSSWCCCCWSSS",
      "SSSSWCCWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 97,
    "sceneId": "luminous_nebula",
    "name": "霓虹头盔",
    "palette": {
      "C": "#22D3EE",
      "R": "#F472B6",
      "S": "#181036",
      "W": "#FAF5FF",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWCCCCWWSS",
      "SWCCCCCCCCWS",
      "SCCRRRRRRCCS",
      "SCWYYYYYYWCS",
      "SCWRRRRRRWCS",
      "SCCCCCCCCCCS",
      "SSCWWWWWWCSS",
      "SSCWYYYYWCSS",
      "SSSCWWWWCSSS",
      "SSSSWWWWSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 98,
    "sceneId": "luminous_nebula",
    "name": "光刃太刀",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "R": "#FB7185",
      "S": "#120F2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSSWGGWSSSS",
      "SSSSWGGWSSSS",
      "SSSSWGGWSSSS",
      "SSSSWGGWSSSS",
      "SSSSWGGWSSSS",
      "SSRRRRRRRRSS",
      "SSWCCWWCCWSS",
      "SSSSGRRGSSSS",
      "SSSSGRRGSSSS",
      "SSSSCCCCSSSS"
    ]
  },
  {
    "level": 99,
    "sceneId": "luminous_nebula",
    "name": "街机堡垒",
    "palette": {
      "C": "#2DD4BF",
      "R": "#E879F9",
      "S": "#1E123B",
      "W": "#FDF4FF",
      "Y": "#FACC15"
    },
    "grid": [
      "SWSWSWWSWSWS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWRRRRRRWYS",
      "SYWRCCCCRWYS",
      "SYWRCWWCRWYS",
      "SYYYYYYYYYYS",
      "SYRSSRRSSRYS",
      "SYRSSRRSSRYS",
      "SYYYYYYYYYYS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 100,
    "sceneId": "luminous_nebula",
    "name": "超导飞碟",
    "palette": {
      "C": "#06B6D4",
      "P": "#8B5CF6",
      "R": "#EC4899",
      "S": "#101633",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SWWSSWWSSWWS",
      "WCCSWCCWSCCW",
      "SCPWCPPCWPCS",
      "SSCWRRRRWCSS",
      "SSCWRWWRWCSS",
      "SSCPPPPPPCSS",
      "SWCSSCCSSCWS",
      "SCSSSSSSSSCS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 101,
    "sceneId": "binary_corridor",
    "name": "DNA双螺旋",
    "palette": {
      "B": "#0284C7",
      "C": "#2DD4BF",
      "G": "#34D399",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSPG",
      "YSCCCCCCCCSS",
      "SSCCCCCCCCSS",
      "SSBBWWWWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWYYWBBSS",
      "SSBBWWWWBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SYSSSBBSSSSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 102,
    "sceneId": "binary_corridor",
    "name": "量子原子",
    "palette": {
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YPSSSSSSSSSS",
      "SYSSSYYSSSYG",
      "SYSSYSSYSSYS",
      "SOOOOOOOOOOS",
      "SOYYYYYYYYOS",
      "SOYCYPPYCYOS",
      "SOYYYYYYYYOS",
      "SOOOOOOOOOOS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 103,
    "sceneId": "binary_corridor",
    "name": "黑洞视界",
    "palette": {
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSSSSOOSSSSS",
      "SSCCSWWSCCSS",
      "SCYCCWWCCYCS",
      "SCCCCWWCCCCS",
      "SSCCSWWSCCSS",
      "SSPPSWWSPPSS",
      "SPYPSWWSPYPS",
      "SSPPSWWSPPSS",
      "SSSPSWWSPSSS",
      "SSSSSSSSSSSY",
      "GSPSSSSSSSYG"
    ]
  },
  {
    "level": 104,
    "sceneId": "binary_corridor",
    "name": "太空望远镜",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSSSSSSSSGS",
      "SSSSSCCSSSSP",
      "SSSSYYYYSSSS",
      "SSSYCCCCYSSS",
      "SSOOOOPPPPSS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPS",
      "SOOOOOPPPPPS",
      "SOOOCCCCPPPY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 105,
    "sceneId": "binary_corridor",
    "name": "虫洞星门",
    "palette": {
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSSSSSSSSSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSCCCWPPPPSS",
      "SSWWWWWWWWSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SSOOOWGGGGSS",
      "SYSSSSSSSSSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 106,
    "sceneId": "binary_corridor",
    "name": "戴森球核",
    "palette": {
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSSSSYYOSPS",
      "SSSSSYYOSSSG",
      "SSSSYYOSSSSS",
      "SSSYYOSSSSSS",
      "SSSYYWWYYOSS",
      "SSSSYWWYYOSS",
      "SSSSSSYYOSSS",
      "SSSSSYYOSSSS",
      "SSSSYYOSSSSS",
      "SSSYYOSSSSGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 107,
    "sceneId": "binary_corridor",
    "name": "引力波纹",
    "palette": {
      "B": "#0284C7",
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSOOOOSSSS",
      "SCCCOOOOCCCS",
      "SCBBOYYOBBCS",
      "SCBBOYYOBBCS",
      "SCCCOOOOCCCS",
      "SSSSOOOOSSSS",
      "SSSSSWWSSSSS",
      "SPSSSWWSSSSY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 108,
    "sceneId": "binary_corridor",
    "name": "超新星核",
    "palette": {
      "B": "#0D9488",
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGPPPPPPPPGS",
      "SSPCCCCCCPSS",
      "SSPCWWWWCPSS",
      "SSPCWWWWCPSS",
      "SSPCCCCCCPSS",
      "SSPPPPPPPPSS",
      "SSPOYOOGOPSS",
      "SSPBBBBBBPSS",
      "SSPBBBBBBPSS",
      "SSPPPPPPPPPY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 109,
    "sceneId": "binary_corridor",
    "name": "反物质舱",
    "palette": {
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSPG",
      "YSSSSSSSSSSS",
      "SCCCCSSCCCCS",
      "SCCCCSSCCCCS",
      "SSSWWWWWWSSS",
      "SSSWOOOOWSSS",
      "SSSWOYYOWSSS",
      "SSSWOOOOWSSS",
      "SSSWWWWWWSSS",
      "SSSPSSSSPSSS",
      "SYPSSSSSSPSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 110,
    "sceneId": "binary_corridor",
    "name": "星云旋涡",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YPSSYYYYSSSS",
      "SYYYYYYYYYYG",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSSSWWWWSSSS",
      "SSSSOOOOSSSS",
      "SSGGGGGGGGSS",
      "SSGGGGGGGGGY",
      "CCCCCCCCCCCC"
    ]
  },
  {
    "level": 111,
    "sceneId": "binary_corridor",
    "name": "量子沙漏",
    "palette": {
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSSSSSSSSSSS",
      "SSSYYYYYYSSS",
      "SSSYCCCCYSSS",
      "SSSYCCCCYSSS",
      "SSSYYYYYYSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSOOYYYSS",
      "SSSSSOOSSSSS",
      "SSSSSOOWWSSY",
      "GSPSSSSSSSYG"
    ]
  },
  {
    "level": 112,
    "sceneId": "binary_corridor",
    "name": "全息星图",
    "palette": {
      "B": "#2563EB",
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSSSSSSSSGS",
      "SSWWWWWWWWSP",
      "SSWCCCCCCWSS",
      "SSWCWWWCCWSS",
      "SSWCWWWCCWSS",
      "SSWCCCCCCWSS",
      "SSWCCCCCCWSS",
      "SSWOOOOOOWSS",
      "SSWOOOOOOWSS",
      "SSSBBBBBBSSY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 113,
    "sceneId": "binary_corridor",
    "name": "培养皿核心",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSSOOOOSSSS",
      "SSSOOCCOOSSS",
      "SSOSSCCSSOSS",
      "SOOSSCCSSOOS",
      "SOPPPYYPPPOS",
      "SOPPPYYPPPOS",
      "SOOSSCCSSOOS",
      "SSOSSCCSSOSS",
      "SSSOOCCOOSSS",
      "SYSSOOOOSSSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 114,
    "sceneId": "binary_corridor",
    "name": "等离子光球",
    "palette": {
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSSOOOOSSPS",
      "SSSWWWWWWSSG",
      "SSSWGGGGWSSS",
      "SSSWCCCCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCYYCWSSS",
      "SSSWCCCCWSSS",
      "SSSWGGGGWSSS",
      "SSSWWWWWWSSS",
      "SSSSOOOOSSGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 115,
    "sceneId": "binary_corridor",
    "name": "超立方体",
    "palette": {
      "B": "#2563EB",
      "C": "#22D3EE",
      "G": "#10B981",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSBBBBBBBBSS",
      "SSBPPPPPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPYYPPBSS",
      "SSBPPPPPPBSS",
      "SSBCCCCCCBSS",
      "SSBCWWWWCBSS",
      "SSBCWWWWCBSS",
      "SSBCCCCCCBSS",
      "SPBBBBBBBBSY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 116,
    "sceneId": "binary_corridor",
    "name": "恒星熔炉",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSSSWWSSSGS",
      "SSSSSWWSSSSS",
      "SSSCCCCCCSSS",
      "SSSCOOOOCSSS",
      "SPPPOYYOPPPS",
      "SPPPOYYOPPPS",
      "SPPPOOOOPPPS",
      "SSSCCCCCCSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSPY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 117,
    "sceneId": "binary_corridor",
    "name": "星际罗盘",
    "palette": {
      "B": "#0D9488",
      "C": "#38BDF8",
      "G": "#4ADE80",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSPG",
      "YSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSWWWWWWSSS",
      "SSCCWWWWCCSS",
      "SCCCWWWWCCCS",
      "SCCCYYYYCCCS",
      "SSBBYYYYBBSS",
      "SSSBBBBBBSSS",
      "SSSSBBBBSSSS",
      "SYSSSBBSSSSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 118,
    "sceneId": "binary_corridor",
    "name": "量子密钥",
    "palette": {
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YPSSSOOSSSSS",
      "SSSSOOOOSSSG",
      "SSSSWWWWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWCCWSSSS",
      "SSSSWWWWSSSS",
      "SSSOWWWWOSSS",
      "SSOOWWWWOOSS",
      "SSOSYYYYSOSS",
      "SSSSSOOSSSGY",
      "GSSSSOOSSSYG"
    ]
  },
  {
    "level": 119,
    "sceneId": "binary_corridor",
    "name": "光子护盾",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSCCSSSYG",
      "YSSSSCCSSSSS",
      "SSWWWWWWWWSS",
      "SSWWWWWWWWSS",
      "SOWSSSSSSWOS",
      "SOWSCSSCSWOS",
      "SOWSCSSCSWOS",
      "SOWSSSSSSWOS",
      "SSWWWWWWWWSS",
      "SSWWGGGGWWSS",
      "SSSOOOOOOSSY",
      "GSPSSSSSSSYG"
    ]
  },
  {
    "level": 120,
    "sceneId": "binary_corridor",
    "name": "暗物质晶",
    "palette": {
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSSSSSSSSGS",
      "SSSSSSSSSSSP",
      "SSSSYYYYSSCC",
      "SSSOOOOOCCPP",
      "SSSYYYCCPWSS",
      "SSSOCCWPOSSS",
      "SSCCPPYYYSSS",
      "CCPWOOOOSSSS",
      "WPSSSSSSSSSS",
      "SSSSSSSSSSSY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 121,
    "sceneId": "pulsar_abyss",
    "name": "轨道空间站",
    "palette": {
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSOOOOOOSSS",
      "SSSOYYYYOSSS",
      "SSSOOOOOOSSS",
      "SCWCWCWCWCWS",
      "SSCWCWCWCWSS",
      "SSSCWCWCWSSS",
      "SSSSCWCWSSSS",
      "SSSSSCWSSSSS",
      "SSSSSWCSSSSS",
      "SYSSSCWSSSSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 122,
    "sceneId": "pulsar_abyss",
    "name": "星海鲸影",
    "palette": {
      "B": "#0284C7",
      "C": "#2DD4BF",
      "G": "#34D399",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSSWWWWSSPS",
      "SSSBBBBBBSSG",
      "SSSBSSSSBSSS",
      "SSSBGGGGBSSS",
      "SSSBGGGGBSSS",
      "SSSBCCCCBSSS",
      "SSSBCCCCBSSS",
      "SSSBYYYYBSSS",
      "SSSBYYYYBSSS",
      "SSSBBBBBBSGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 123,
    "sceneId": "pulsar_abyss",
    "name": "宇宙灯塔",
    "palette": {
      "B": "#0D9488",
      "C": "#38BDF8",
      "G": "#4ADE80",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSSSSYYSSSSS",
      "SSSSSYYSSSSS",
      "SSSSBBBBSSSS",
      "SSSSBCWBSSSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SSPPBCWBPPSS",
      "SSYPBBBBPYSS",
      "SPPPBBBBPPSY",
      "GCCCCCCCCCCG"
    ]
  },
  {
    "level": 124,
    "sceneId": "pulsar_abyss",
    "name": "脉冲星环",
    "palette": {
      "B": "#2563EB",
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSOSOOSOSGS",
      "SSSWSWWSWSSS",
      "SOWBBBBBBWOS",
      "SSSBCCCCBSSS",
      "SOWBCYYCBWOS",
      "SOWBCYYCBWOS",
      "SSSBCCCCBSSS",
      "SOWBBBBBBWOS",
      "SSSWSWWSWSSS",
      "SSSOSOOSOSPY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 125,
    "sceneId": "pulsar_abyss",
    "name": "次元传送阵",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "O": "#F59E0B",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSPG",
      "YSOOOOOOOOSS",
      "SSWWWWWWWWSS",
      "SSSCCCCCCSSS",
      "SSSSCCCCSSSS",
      "SSSSSCCSSSSS",
      "SSSSSPPSSSSS",
      "SSSSPPPPSSSS",
      "SSSYYYYYYSSS",
      "SSYYYYYYYYSS",
      "SYOOOOOOOOSY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 126,
    "sceneId": "pulsar_abyss",
    "name": "曲率引擎",
    "palette": {
      "B": "#0D9488",
      "C": "#38BDF8",
      "G": "#4ADE80",
      "O": "#FB7185",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YPPSSSSSSPSS",
      "SSPPSSSSPPSG",
      "SSWWWWWWWWSS",
      "SSWBBBBBBWSS",
      "SSWBYBBYBWSS",
      "SSWBYBBYBWSS",
      "SSWBBOOBBWSS",
      "SCCWWWWWWCCS",
      "SSWWWWWWWWSS",
      "SSSPPPPPPSGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 127,
    "sceneId": "pulsar_abyss",
    "name": "能量圣杯",
    "palette": {
      "B": "#2563EB",
      "C": "#22D3EE",
      "G": "#10B981",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSYG",
      "YSSCCCCCCSSS",
      "SSCWWWWWWCSS",
      "SSCSSSSSSCSS",
      "SSCSSSSSSCSS",
      "SPPPSSSSPPPS",
      "SPYPBBBBPYPS",
      "SPYPBGGBPYPS",
      "SPYPBBBBPYPS",
      "SPPPSSSSPPPS",
      "SSSSSSSSSSSY",
      "GSPSSSSSSSYG"
    ]
  },
  {
    "level": 128,
    "sceneId": "pulsar_abyss",
    "name": "神经矩阵",
    "palette": {
      "C": "#2DD4BF",
      "G": "#34D399",
      "P": "#A78BFA",
      "S": "#0B1E2E",
      "W": "#ECFEFF",
      "Y": "#FDE047"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YGSSPGGCWSGS",
      "SSSPYYYYCWSP",
      "SSSSPGGCWSSS",
      "SSSSSCWSSSSS",
      "SSSCWGGGPSSS",
      "SSCWYYYYYPSS",
      "SSCWGGGGGPSS",
      "SSSSCWYPSSSS",
      "SSSSSPCWSSSS",
      "SSSPYYYYCWSY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 129,
    "sceneId": "pulsar_abyss",
    "name": "星象天体仪",
    "palette": {
      "B": "#0D9488",
      "C": "#38BDF8",
      "G": "#4ADE80",
      "P": "#C084FC",
      "S": "#0D1A30",
      "W": "#F0FDFA",
      "Y": "#FACC15"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YCSSSGSSSSPS",
      "SSCSSGSSSPSS",
      "SSSCSGSSPSSS",
      "SSSSCGSPSSSS",
      "SBBBBWWBBBBS",
      "SSSSSWWSSSSS",
      "SSSSPGSCSSSS",
      "SSSPSGSSCSSS",
      "SSPSSGSSSCSS",
      "SPSSSGSSSSCY",
      "GSYSSSSSSSYG"
    ]
  },
  {
    "level": 130,
    "sceneId": "pulsar_abyss",
    "name": "创世星核",
    "palette": {
      "C": "#22D3EE",
      "G": "#10B981",
      "O": "#F97316",
      "P": "#818CF8",
      "S": "#091828",
      "W": "#F0F9FF",
      "Y": "#FEF08A"
    },
    "grid": [
      "GYSSSSSSSSSG",
      "YSSCCCCCCSPS",
      "SSCOOOOOOCSG",
      "SCOOYWYWOOCS",
      "SCOYWSSYWOCS",
      "SCOWSSSSYOCS",
      "SCPYSSSSWPCS",
      "SCPWYSSWYPCS",
      "SCPPWYWYPPCS",
      "SSCPPPPPPCSS",
      "SSSCCCCCCSGY",
      "GSSSSSSSSSYG"
    ]
  },
  {
    "level": 131,
    "sceneId": "pulsar_abyss",
    "name": "虫洞跃迁",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "S": "#0A1B2E",
      "W": "#ECFDF5",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSWWWWWWWWSS",
      "SWGGGGGGGGWS",
      "WGCCCCCCCCGW",
      "WGCYYYYYYCGW",
      "WGCYSSSSYCGW",
      "WGCYSSSSYCGW",
      "WGCYSSSSYCGW",
      "WGCYYYYYYCGW",
      "WGCCCCCCCCGW",
      "SWGGGGGGGGWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 132,
    "sceneId": "pulsar_abyss",
    "name": "量子胶囊",
    "palette": {
      "B": "#60A5FA",
      "G": "#10B981",
      "O": "#FBBF24",
      "S": "#0B1E2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWGGGGWWSS",
      "SWGGBBBBGGWS",
      "SGBBWWWWBBGS",
      "SGBWOOOOWBGS",
      "SGBWOOOOWBGS",
      "SGBBWWWWBBGS",
      "SGGGGGGGGGGS",
      "SGBBBBBBBBGS",
      "SWGGGGGGGGWS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 133,
    "sceneId": "pulsar_abyss",
    "name": "基因双螺",
    "palette": {
      "C": "#22D3EE",
      "P": "#A78BFA",
      "S": "#0F1C36",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSWSSWWSSWSS",
      "SWPSWPPWSPWS",
      "SSPWPSSPWPSS",
      "SSSCCSSCCSSS",
      "SSPWPSSPWPSS",
      "SWPSWPPWSPWS",
      "SWPSWPPWSPWS",
      "SSPWPSSPWPSS",
      "SSSCCSSCCSSS",
      "SSPWPSSPWPSS",
      "SWPSWPPWSPWS",
      "SSWSSWWSSWSS"
    ]
  },
  {
    "level": 134,
    "sceneId": "pulsar_abyss",
    "name": "引力球体",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "S": "#0A1B2E",
      "W": "#ECFDF5",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWGGGGGGWSS",
      "SWGCCCCCCGWS",
      "SWGCYYYYCGWS",
      "SGCYWWWWYCGS",
      "SGCYYYYYYCGS",
      "SWGCCCCCCGWS",
      "SSWGGGGGGWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 135,
    "sceneId": "pulsar_abyss",
    "name": "分光棱镜",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "S": "#0A1B2E",
      "W": "#ECFDF5",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWGGWSSSS",
      "SSSWGCCGWSSS",
      "SSWGWCCWGWSS",
      "SWGWYYYYWGWS",
      "SGWYWWWWYWGS",
      "SGCCYYYYCCGS",
      "SWGGGGGGGGWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 136,
    "sceneId": "pulsar_abyss",
    "name": "聚变反应",
    "palette": {
      "B": "#60A5FA",
      "C": "#2DD4BF",
      "G": "#10B981",
      "S": "#0B1E2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSWCCWWCCWSS",
      "SWCGGCCGGCWS",
      "SCGBBGGBBGCS",
      "SCGBWBBWBGCS",
      "SCGWBWWBWGCS",
      "SCGBWBBWBGCS",
      "SCGBBGGBBGCS",
      "SWCGGCCGGCWS",
      "SSWCCWWCCWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 137,
    "sceneId": "pulsar_abyss",
    "name": "超新星晶",
    "palette": {
      "G": "#4ADE80",
      "P": "#A78BFA",
      "S": "#0F1C36",
      "W": "#F0FDFA",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWGGWSSSS",
      "SSSWGPPGWSSS",
      "SSWGPWWPGWSS",
      "SWGPWYYWPGWS",
      "SGPWYWWYWPGS",
      "SGPWYWWYWPGS",
      "SWGPWYYWPGWS",
      "SSWGPWWPGWSS",
      "SSSWGPPGWSSS",
      "SSSSWGGWSSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 138,
    "sceneId": "pulsar_abyss",
    "name": "量子试剂",
    "palette": {
      "B": "#3B82F6",
      "G": "#22C55E",
      "R": "#FB7185",
      "S": "#0D1A2B",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSBBBBSSSS",
      "SSSSBWWBSSSS",
      "SSSSBWWBSSSS",
      "SSSWBBBBWSSS",
      "SSWBRRRRBWSS",
      "SWBRGGGGRBWS",
      "SBRGWWWWGRBS",
      "SBRRGGGGRRBS",
      "SBBBBBBBBBBS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 139,
    "sceneId": "pulsar_abyss",
    "name": "磁能芯片",
    "palette": {
      "C": "#38BDF8",
      "G": "#34D399",
      "P": "#C084FC",
      "S": "#0A1B2E",
      "W": "#ECFDF5"
    },
    "grid": [
      "SSWSWSSWSWSS",
      "SPPPPPPPPPPS",
      "WPWWWWWWWWPW",
      "SPWGGGGGGWPS",
      "WPWGCCCCGWPW",
      "SPWGCWWCGWPS",
      "WPWGCCCCGWPW",
      "SPWGGGGGGWPS",
      "WPWWWWWWWWPW",
      "SPPPPPPPPPPS",
      "SSWSWSSWSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 140,
    "sceneId": "pulsar_abyss",
    "name": "电离雷束",
    "palette": {
      "B": "#60A5FA",
      "C": "#2DD4BF",
      "G": "#10B981",
      "S": "#0B1E2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSWCCCCWSSS",
      "SSWCGGGGCWSS",
      "SCCGBBBBGCCS",
      "SCCGBWWBGCCS",
      "SSWCCCCCCWSS",
      "SSSWCCCCWSSS",
      "SSSCGGGGCSSS",
      "SSSSCGGCSSSS",
      "SSSSWCCWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 141,
    "sceneId": "lost_ruins",
    "name": "同步卫星",
    "palette": {
      "C": "#22D3EE",
      "G": "#4ADE80",
      "P": "#A78BFA",
      "S": "#0F1C36",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWCCWSSSS",
      "CCCSCGGCSCCC",
      "CGCWCGGCWCGC",
      "CCCGPPPPGCCC",
      "CGCWCGGCWCGC",
      "CCCSCGGCSCCC",
      "SSSSWCCWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSPPSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 142,
    "sceneId": "lost_ruins",
    "name": "纳米机械",
    "palette": {
      "B": "#3B82F6",
      "C": "#06B6D4",
      "R": "#FB7185",
      "S": "#0D1A2B",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SWWSSWWSSWWS",
      "WCCSWCCWSCCW",
      "SCBWCBBCWBCS",
      "SSCWRRRRWCSS",
      "SSCWRWWRWCSS",
      "SSCBBBBBBCSS",
      "SWCSSCCSSCWS",
      "SCSSSSSSSSCS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 143,
    "sceneId": "lost_ruins",
    "name": "星图罗盘",
    "palette": {
      "G": "#34D399",
      "P": "#C084FC",
      "S": "#0A1B2E",
      "W": "#ECFDF5",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSWWYYWWSSS",
      "SSWYPPPPYWSS",
      "SWYPGWWGPYWS",
      "SWYPWGGWPYWS",
      "WYPGWWWWGPYW",
      "WYPWGWWGWPYW",
      "SWYPWGGWPYWS",
      "SWYPGWWGPYWS",
      "SSWYPPPPYWSS",
      "SSSWWYYWWSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 144,
    "sceneId": "lost_ruins",
    "name": "时空密钥",
    "palette": {
      "C": "#2DD4BF",
      "G": "#10B981",
      "O": "#FBBF24",
      "S": "#0B1E2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWOOOOOOWSS",
      "SSWOGGGGOWSS",
      "SSWOOOOOOWSS",
      "SSSWWWWWWSSS",
      "SSSSWOOWSSSS",
      "SSSSWOOWSSSS",
      "SSSSOCCOSSSS",
      "SSSSWOOWSSSS",
      "SSSSOCCOSSSS",
      "SSSSWSSWSSSS"
    ]
  },
  {
    "level": 145,
    "sceneId": "lost_ruins",
    "name": "实验穹顶",
    "palette": {
      "C": "#22D3EE",
      "G": "#4ADE80",
      "P": "#A78BFA",
      "S": "#0F1C36",
      "W": "#F0FDFA"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SCCCCCCCCCCS",
      "SCWWWWWWWWCS",
      "SCWGGGGGGWCS",
      "SCWGPPPPGWCS",
      "SCWGPWWPGWCS",
      "SCWGPPPPGWCS",
      "SCWGGGGGGWCS",
      "SCWWWWWWWWCS",
      "SCCCCCCCCCCS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 146,
    "sceneId": "lost_ruins",
    "name": "深空信标",
    "palette": {
      "B": "#3B82F6",
      "C": "#06B6D4",
      "G": "#22C55E",
      "S": "#0D1A2B",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSBBSSSSS",
      "SSSSBWWBSSSS",
      "SSSBWWWWBSSS",
      "SSWSGGGGSWSS",
      "SSSWGCCGWSSS",
      "SSSSGCCGSSSS",
      "SSSSGGGGSSSS",
      "SSSGWWWWGSSS",
      "SSGGCCCCGGSS",
      "SGGCCCCCCGGS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 147,
    "sceneId": "lost_ruins",
    "name": "能量涡轮",
    "palette": {
      "C": "#38BDF8",
      "P": "#C084FC",
      "S": "#0A1B2E",
      "W": "#ECFDF5",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSWSSCCSSWSS",
      "SWCSSCCSSCWS",
      "SCYCCCCCCYCS",
      "SSCYYYYYYCSS",
      "WCCYPWWPYCCW",
      "WCCYPWWPYCCW",
      "SSCYYYYYYCSS",
      "SCYCCCCCCYCS",
      "SWCSSCCSSCWS",
      "SSWSSCCSSWSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 148,
    "sceneId": "lost_ruins",
    "name": "量子王冠",
    "palette": {
      "B": "#60A5FA",
      "C": "#2DD4BF",
      "O": "#FBBF24",
      "S": "#0B1E2D",
      "W": "#E0F2FE"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSSCCSSSSS",
      "SWSSWWWWSSWS",
      "SBSWBBBBWSBS",
      "SBWBOBBOBWBS",
      "SBBOCOOCOBBS",
      "SBOOCOOCOOBS",
      "SBBBBBBBBBBS",
      "SBWWWWWWWWBS",
      "SBBBBBBBBBBS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 149,
    "sceneId": "lost_ruins",
    "name": "重离子炮",
    "palette": {
      "C": "#22D3EE",
      "G": "#4ADE80",
      "S": "#0F1C36",
      "W": "#F0FDFA",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSWGGWSSSS",
      "SSSSYWWYSSSS",
      "SSSSYWWYSSSS",
      "SSSYYCCYYSSS",
      "SSWYCCCCYWSS",
      "SYYYCGGCYYYS",
      "SYCCCGGCCCYS",
      "SYYYYYYYYYYS",
      "SWYCCYYCCYWS",
      "SYYSSYYSSYYS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 150,
    "sceneId": "lost_ruins",
    "name": "科研巡航",
    "palette": {
      "B": "#3B82F6",
      "C": "#06B6D4",
      "G": "#22C55E",
      "S": "#0D1A2B",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWGGWSSSS",
      "SSSSGGGGSSSS",
      "SSSWGCCGWSSS",
      "SSWGCBBCGWSS",
      "SWGCCWWCCGWS",
      "SGGCCCCCCGGS",
      "SGCGGGGGGCGS",
      "SGGGBBBBGGGS",
      "SSWGWWWWGWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 151,
    "sceneId": "lost_ruins",
    "name": "要塞主城",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SWSWSWWSWSWS",
      "SRRRRRRRRRRS",
      "SRWWWWWWWWRS",
      "SRWOOOOOOWRS",
      "SRWOYYYYOWRS",
      "SRWOYWWYOWRS",
      "SRRRRRRRRRRS",
      "SROSSOOSSORS",
      "SROSSOOSSORS",
      "SRRRRRRRRRRS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 152,
    "sceneId": "lost_ruins",
    "name": "重装炮塔",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSYWWYSSSS",
      "SSSYYWWYYSSS",
      "SSWYPPPPYWSS",
      "SYYPCCCCPYYS",
      "SYYPCWWCPYYS",
      "SYWYYYYYYWYS",
      "SYYPPPPPPYYS",
      "SWWWWWWWWWWS",
      "SYYYYYYYYYYS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 153,
    "sceneId": "lost_ruins",
    "name": "泰坦神盾",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWGGGGGGWYS",
      "SYWGOOOOGWYS",
      "SYWGOWWOGWYS",
      "SYWGOOOOGWYS",
      "SSYWGGGGWYSS",
      "SSYWGGGGWYSS",
      "SSSYWGGWYSSS",
      "SSSSYWWYSSSS",
      "SSSSSYYSSSSS"
    ]
  },
  {
    "level": 154,
    "sceneId": "lost_ruins",
    "name": "轨道巨炮",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSWCCWSSSS",
      "SSSSBWWBSSSS",
      "SSSSBWWBSSSS",
      "SSSBBRRBBSSS",
      "SSWBRRRRBWSS",
      "SBBBRCCRBBBS",
      "SBRRRCCRRRBS",
      "SBBBBBBBBBBS",
      "SWBRRBBRRBWS",
      "SBBSSBBSSBBS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 155,
    "sceneId": "lost_ruins",
    "name": "星舰巡洋",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWRRWSSSS",
      "SSSSRRRRSSSS",
      "SSSWROORWSSS",
      "SSWROYYORWSS",
      "SWROOWWOORWS",
      "SRROOOOOORRS",
      "SRORRRRRRORS",
      "SRRRYYYYRRRS",
      "SSWRWWWWRWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 156,
    "sceneId": "lost_ruins",
    "name": "指挥战盔",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWRRRRWWSS",
      "SWRRRRRRRRWS",
      "SRROOOOOORRS",
      "SRWYYYYYYWRS",
      "SRWOOOOOOWRS",
      "SRRRRRRRRRRS",
      "SSRWWWWWWRSS",
      "SSRWYYYYWRSS",
      "SSSRWWWWRSSS",
      "SSSSWWWWSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 157,
    "sceneId": "lost_ruins",
    "name": "星辉光剑",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSSWYYWSSSS",
      "SSSSWYYWSSSS",
      "SSSSWYYWSSSS",
      "SSSSWYYWSSSS",
      "SSSSWYYWSSSS",
      "SSPPPPPPPPSS",
      "SSWCCWWCCWSS",
      "SSSSYPPYSSSS",
      "SSSSYPPYSSSS",
      "SSSSCCCCSSSS"
    ]
  },
  {
    "level": 158,
    "sceneId": "lost_ruins",
    "name": "重型步行",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSYYYYYYYYSS",
      "SYWWWWWWWWYS",
      "SYWOOOOOOWYS",
      "SYYGGGGGGYYS",
      "SWYYYYYYYYWS",
      "SSYYYYYYYYSS",
      "SSYSSYYSSYSS",
      "SYYSSSSSSYYS",
      "SYGSSSSSSGYS",
      "SWWSSSSSSWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 159,
    "sceneId": "lost_ruins",
    "name": "护卫战机",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SWWSSWWSSWWS",
      "WBBSWBBWSBBW",
      "SBRWBRRBWRBS",
      "SSBWCCCCWBSS",
      "SSBWCWWCWBSS",
      "SSBRRRRRRBSS",
      "SWBSSBBSSBWS",
      "SBSSSSSSSSBS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 160,
    "sceneId": "lost_ruins",
    "name": "防空卫星",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWRRWSSSS",
      "RRRSROORSRRR",
      "RORWROORWROR",
      "RRROYYYYORRR",
      "RORWROORWROR",
      "RRRSROORSRRR",
      "SSSSWRRWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSYYSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 161,
    "sceneId": "event_horizon",
    "name": "绯红核心",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSWRRWWRRWSS",
      "SWROORROORWS",
      "SROYYOOYYORS",
      "SROYWYYWYORS",
      "SROWYWWYWORS",
      "SROYWYYWYORS",
      "SROYYOOYYORS",
      "SWROORROORWS",
      "SSWRRWWRRWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 162,
    "sceneId": "event_horizon",
    "name": "战机双翼",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSCCSSSSS",
      "SSSSWWWWSSSS",
      "WSSSYYYYSSSW",
      "WYSWYPPYWSYW",
      "WYYYPPPPYYYW",
      "SYPPPCCPPPYS",
      "SYYYPPPPYYYS",
      "SSWYYYYYYWSS",
      "SSSWYYYYWSSS",
      "SSSSWYYWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 163,
    "sceneId": "event_horizon",
    "name": "统帅冠冕",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSSOOSSSSS",
      "SWSSWWWWSSWS",
      "SYSWYYYYWSYS",
      "SYWYGYYGYWYS",
      "SYYGOGGOGYYS",
      "SYGGOGGOGGYS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYYYYYYYYYYS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 164,
    "sceneId": "event_horizon",
    "name": "堡垒晶核",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWBBWSSSS",
      "SSSWBRRBWSSS",
      "SSWBRWWRBWSS",
      "SWBRWCCWRBWS",
      "SBRWCWWCWRBS",
      "SBRWCWWCWRBS",
      "SWBRWCCWRBWS",
      "SSWBRWWRBWSS",
      "SSSWBRRBWSSS",
      "SSSSWBBWSSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 165,
    "sceneId": "event_horizon",
    "name": "能量护罩",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWRRRRRRWSS",
      "SWROOOOOORWS",
      "SWROYYYYORWS",
      "SROYWWWWYORS",
      "SROYYYYYYORS",
      "SWROOOOOORWS",
      "SSWRRRRRRWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 166,
    "sceneId": "event_horizon",
    "name": "跃迁星门",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSWWWWWWWWSS",
      "SWRRRRRRRRWS",
      "WROOOOOOOORW",
      "WROYYYYYYORW",
      "WROYSSSSYORW",
      "WROYSSSSYORW",
      "WROYSSSSYORW",
      "WROYYYYYYORW",
      "WROOOOOOOORW",
      "SWRRRRRRRRWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 167,
    "sceneId": "event_horizon",
    "name": "指令秘钥",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWYYYYYYWSS",
      "SSWYCCCCYWSS",
      "SSWYYYYYYWSS",
      "SSSWWWWWWSSS",
      "SSSSWYYWSSSS",
      "SSSSWYYWSSSS",
      "SSSSYPPYSSSS",
      "SSSSWYYWSSSS",
      "SSSSYPPYSSSS",
      "SSSSWSSWSSSS"
    ]
  },
  {
    "level": 168,
    "sceneId": "event_horizon",
    "name": "荣耀勋章",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSWYYWWYYWSS",
      "SSYGGYYGGYSS",
      "SSSWWSSWWSSS",
      "SSYYYYYYYYSS",
      "SYWGGGGGGWYS",
      "SYWOOOOOOWYS",
      "SYWOWWWWOWYS",
      "SYWGGGGGGWYS",
      "SSYYYYYYYYSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 169,
    "sceneId": "event_horizon",
    "name": "要塞闸门",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SBBBBBBBBBBS",
      "SBWWWWWWWWBS",
      "SBWRRRRRRWBS",
      "SBWSSCCSSWBS",
      "SBWSSSSSSWBS",
      "SBWSSSSSSWBS",
      "SBWSSSSSSWBS",
      "SBWSSSSSSWBS",
      "SBBSSSSSSBBS",
      "SBBSSSSSSBBS",
      "SWWWSSSSWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 170,
    "sceneId": "event_horizon",
    "name": "爆能涡轮",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSWSSRRSSWSS",
      "SWRSSRRSSRWS",
      "SRORRRRRRORS",
      "SSROOOOOORSS",
      "WRROYWWYORRW",
      "WRROYWWYORRW",
      "SSROOOOOORSS",
      "SRORRRRRRORS",
      "SWRSSRRSSRWS",
      "SSWSSRRSSWSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 171,
    "sceneId": "event_horizon",
    "name": "警戒灯塔",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSYYSSSSS",
      "SSSSYWWYSSSS",
      "SSSYWWWWYSSS",
      "SSWSRRRRSWSS",
      "SSSWROORWSSS",
      "SSSSROORSSSS",
      "SSSSRRRRSSSS",
      "SSSRWWWWRSSS",
      "SSRROOOORRSS",
      "SRROOOOOORRS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 172,
    "sceneId": "event_horizon",
    "name": "战备空投",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWYYYYWWSS",
      "SWYYPPPPYYWS",
      "SYPPWWWWPPYS",
      "SYPWCCCCWPYS",
      "SYPWCCCCWPYS",
      "SYPPWWWWPPYS",
      "SYYYYYYYYYYS",
      "SYPPPPPPPPYS",
      "SWYYYYYYYYWS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 173,
    "sceneId": "event_horizon",
    "name": "突击战斧",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWYYYYYYWSS",
      "SWYGGGGGGYWS",
      "SYGSSOOSSGYS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSGGSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSSOOSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 174,
    "sceneId": "event_horizon",
    "name": "装甲运输",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSCCSSCCSSS",
      "SSCWWCCWWCSS",
      "SBBBBBBBBBBS",
      "SBRWWRRWWRBS",
      "SBRRRRRRRRBS",
      "SBBBBBBBBBBS",
      "SSBBBBBBBBSS",
      "SSWSSWWSSWSS",
      "SSWWWSSWWWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 175,
    "sceneId": "event_horizon",
    "name": "星核钻机",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWRRWSSSS",
      "SSSWRRRRWSSS",
      "SSSRORRORSSS",
      "SSWRORRORWSS",
      "SSRROOOORRSS",
      "SSRRORRORRSS",
      "SWRRRRRRRRWS",
      "SROOOOOOOORS",
      "SRRYYRRYYRRS",
      "SRRRRRRRRRRS",
      "SSWSSWWSSWSS"
    ]
  },
  {
    "level": 176,
    "sceneId": "event_horizon",
    "name": "战术罗盘",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSWWRRWWSSS",
      "SSWROOOORWSS",
      "SWROYWWYORWS",
      "SWROWYYWORWS",
      "WROYWWWWYORW",
      "WROWYWWYWORW",
      "SWROWYYWORWS",
      "SWROYWWYORWS",
      "SSWROOOORWSS",
      "SSSWWRRWWSSS",
      "SSSSSWWSSSSS"
    ]
  },
  {
    "level": 177,
    "sceneId": "event_horizon",
    "name": "量子护盾",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWPPPPPPWYS",
      "SYWPCCCCPWYS",
      "SYWPCWWCPWYS",
      "SYWPCCCCPWYS",
      "SSYWPPPPWYSS",
      "SSYWPPPPWYSS",
      "SSSYWPPWYSSS",
      "SSSSYWWYSSSS",
      "SSSSSYYSSSSS"
    ]
  },
  {
    "level": 178,
    "sceneId": "event_horizon",
    "name": "脉冲巨炮",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSSWWSSSSS",
      "SSSSYWWYSSSS",
      "SSSYYWWYYSSS",
      "SSWYGGGGYWSS",
      "SYYGOOOOGYYS",
      "SYYGOWWOGYYS",
      "SYWYYYYYYWYS",
      "SYYGGGGGGYYS",
      "SWWWWWWWWWWS",
      "SYYYYYYYYYYS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 179,
    "sceneId": "event_horizon",
    "name": "烈焰巡舰",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWBBWSSSS",
      "SSSSBBBBSSSS",
      "SSSWBRRBWSSS",
      "SSWBRCCRBWSS",
      "SWBRRWWRRBWS",
      "SBBRRRRRRBBS",
      "SBRBBBBBBRBS",
      "SBBBCCCCBBBS",
      "SSWBWWWWBWSS",
      "SSSWSSSSWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 180,
    "sceneId": "event_horizon",
    "name": "重甲头盔",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSWWYYYYWWSS",
      "SWYYYYYYYYWS",
      "SYYPPPPPPYYS",
      "SYWCCCCCCWYS",
      "SYWPPPPPPWYS",
      "SYYYYYYYYYYS",
      "SSYWWWWWWYSS",
      "SSYWCCCCWYSS",
      "SSSYWWWWYSSS",
      "SSSSWWWWSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 181,
    "sceneId": "genesis_singularity",
    "name": "裁决之刃",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWWWWSSSS",
      "SSSSWRRWSSSS",
      "SSSSWRRWSSSS",
      "SSSSWRRWSSSS",
      "SSSSWRRWSSSS",
      "SSSSWRRWSSSS",
      "SSOOOOOOOOSS",
      "SSWYYWWYYWSS",
      "SSSSROORSSSS",
      "SSSSROORSSSS",
      "SSSSYYYYSSSS"
    ]
  },
  {
    "level": 182,
    "sceneId": "genesis_singularity",
    "name": "钢铁巨像",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSBBBBBBBBSS",
      "SBWWWWWWWWBS",
      "SBWCCCCCCWBS",
      "SBBRRRRRRBBS",
      "SWBBBBBBBBWS",
      "SSBBBBBBBBSS",
      "SSBSSBBSSBSS",
      "SBBSSSSSSBBS",
      "SBRSSSSSSRBS",
      "SWWSSSSSSWWS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 183,
    "sceneId": "genesis_singularity",
    "name": "僚机编队",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SWWSSWWSSWWS",
      "WYYSWYYWSYYW",
      "SYGWYGGYWGYS",
      "SSYWOOOOWYSS",
      "SSYWOWWOWYSS",
      "SSYGGGGGGYSS",
      "SWYSSYYSSYWS",
      "SYSSSSSSSSYS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 184,
    "sceneId": "genesis_singularity",
    "name": "预警轨道",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWBBWSSSS",
      "BBBSBRRBSBBB",
      "BRBWBRRBWBRB",
      "BBBRCCCCRBBB",
      "BRBWBRRBWBRB",
      "BBBSBRRBSBBB",
      "SSSSWBBWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSCCSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 185,
    "sceneId": "genesis_singularity",
    "name": "赤焰反应",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSWYYWWYYWSS",
      "SWYPPYYPPYWS",
      "SYPCCPPCCPYS",
      "SYPCWCCWCPYS",
      "SYPWCWWCWPYS",
      "SYPCWCCWCPYS",
      "SYPCCPPCCPYS",
      "SWYPPYYPPYWS",
      "SSWYYWWYYWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 186,
    "sceneId": "genesis_singularity",
    "name": "天使战翼",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSYYSSSSS",
      "SSSSWWWWSSSS",
      "WSSSRRRRSSSW",
      "WRSWROORWSRW",
      "WRRROOOORRRW",
      "SROOOYYOOORS",
      "SRRROOOORRRS",
      "SSWRRRRRRWSS",
      "SSSWRRRRWSSS",
      "SSSSWRRWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 187,
    "sceneId": "genesis_singularity",
    "name": "帝星之冠",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSSCCSSSSS",
      "SWSSWWWWSSWS",
      "SYSWYYYYWSYS",
      "SYWYPYYPYWYS",
      "SYYPCPPCPYYS",
      "SYPPCPPCPPYS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYYYYYYYYYYS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 188,
    "sceneId": "genesis_singularity",
    "name": "赤晶棱柱",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWYYWSSSS",
      "SSSWYGGYWSSS",
      "SSWYWGGWYWSS",
      "SWYWOOOOWYWS",
      "SYWOWWWWOWYS",
      "SYGGOOOOGGYS",
      "SWYYYYYYYYWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 189,
    "sceneId": "genesis_singularity",
    "name": "聚能光球",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSWWWWWWSSS",
      "SSWBBBBBBWSS",
      "SWBRRRRRRBWS",
      "SWBRCCCCRBWS",
      "SBRCWWWWCRBS",
      "SBRCCCCCCRBS",
      "SWBRRRRRRBWS",
      "SSWBBBBBBWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 190,
    "sceneId": "genesis_singularity",
    "name": "虫洞要塞",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSWWWWWWWWSS",
      "SWYYYYYYYYWS",
      "WYPPPPPPPPYW",
      "WYPCCCCCCPYW",
      "WYPCSSSSCPYW",
      "WYPCSSSSCPYW",
      "WYPCSSSSCPYW",
      "WYPCCCCCCPYW",
      "WYPPPPPPPPYW",
      "SWYYYYYYYYWS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 191,
    "sceneId": "genesis_singularity",
    "name": "装甲金库",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SRRRRRRRRRRS",
      "SRWWWWWWWWRS",
      "SRWOOOOOOWRS",
      "SRWOYYYYOWRS",
      "SRWOYWWYOWRS",
      "SRWOYYYYOWRS",
      "SRWOOOOOOWRS",
      "SRWWWWWWWWRS",
      "SRRRRRRRRRRS",
      "SSWSSWWSSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 192,
    "sceneId": "genesis_singularity",
    "name": "战术芯片",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSWSWSSWSWSS",
      "SYYYYYYYYYYS",
      "WYWWWWWWWWYW",
      "SYWPPPPPPWYS",
      "WYWPCCCCPWYW",
      "SYWPCWWCPWYS",
      "WYWPCCCCPWYW",
      "SYWPPPPPPWYS",
      "WYWWWWWWWWYW",
      "SYYYYYYYYYYS",
      "SSWSWSSWSWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 193,
    "sceneId": "genesis_singularity",
    "name": "电浆闪电",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSWYYYYWSSS",
      "SSWYGGGGYWSS",
      "SYYGOOOOGYYS",
      "SYYGOWWOGYYS",
      "SSWYYYYYYWSS",
      "SSSWYYYYWSSS",
      "SSSYGGGGYSSS",
      "SSSSYGGYSSSS",
      "SSSSWYYWSSSS",
      "SSSSSWWSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 194,
    "sceneId": "genesis_singularity",
    "name": "星战双链",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSWSSWWSSWSS",
      "SWBSWBBWSBWS",
      "SSBWBSSBWBSS",
      "SSSCCSSCCSSS",
      "SSBWBSSBWBSS",
      "SWBSWBBWSBWS",
      "SWBSWBBWSBWS",
      "SSBWBSSBWBSS",
      "SSSCCSSCCSSS",
      "SSBWBSSBWBSS",
      "SWBSWBBWSBWS",
      "SSWSSWWSSWSS"
    ]
  },
  {
    "level": 195,
    "sceneId": "genesis_singularity",
    "name": "能源药舱",
    "palette": {
      "O": "#F59E0B",
      "R": "#EF4444",
      "S": "#26101B",
      "W": "#FEE2E2",
      "Y": "#FEF08A"
    },
    "grid": [
      "SSSSWWWWSSSS",
      "SSSSRRRRSSSS",
      "SSSSRWWRSSSS",
      "SSSSRWWRSSSS",
      "SSSWRRRRWSSS",
      "SSWROOOORWSS",
      "SWROYYYYORWS",
      "SROYWWWWYORS",
      "SROOYYYYOORS",
      "SRRRRRRRRRRS",
      "SSWWWWWWWWSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 196,
    "sceneId": "genesis_singularity",
    "name": "烽火信标",
    "palette": {
      "O": "#F97316",
      "R": "#FB7185",
      "S": "#220F20",
      "W": "#FFF1F2",
      "Y": "#FBBF24"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSWWWWWWSSS",
      "SSSRRRRRRSSS",
      "SSRWYYYYWRSS",
      "SSRYWWWWYRSS",
      "SSRYWWWWYRSS",
      "SSRYYYYYYRSS",
      "SSRRRRRRRRSS",
      "SSSOOOOOOSSS",
      "SSWRRRRRRWSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 197,
    "sceneId": "genesis_singularity",
    "name": "星舰机车",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SSSSWWWWSSSS",
      "SSSWYYYYWSSS",
      "SSWYPPPPYWSS",
      "SYYPCCCCPYYS",
      "WYPPWWWWPPYW",
      "WPPYYYYYYPPW",
      "SYWSSYYSSWYS",
      "SWWSWWWWSWWS",
      "SYWSYWWYSWYS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 198,
    "sceneId": "genesis_singularity",
    "name": "指挥街机",
    "palette": {
      "G": "#34D399",
      "O": "#FB923C",
      "S": "#24121E",
      "W": "#FFFBEB",
      "Y": "#FACC15"
    },
    "grid": [
      "SSSSSSSSSSSS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWGGGGGGWYS",
      "SYWGOOOOGWYS",
      "SYWGGGGGGWYS",
      "SYYYYYYYYYYS",
      "SYGOGWWGOGYS",
      "SYYYYYYYYYYS",
      "SYWSSWWSSWYS",
      "SYYYYYYYYYYS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 199,
    "sceneId": "genesis_singularity",
    "name": "曙光晶簇",
    "palette": {
      "B": "#60A5FA",
      "C": "#22D3EE",
      "R": "#FB7185",
      "S": "#180D22",
      "W": "#F8FAFC"
    },
    "grid": [
      "SSSSSWWSSSSS",
      "SSSSWBBWSSSS",
      "SSWSWBBWSWSS",
      "SWBSBRRBSBWS",
      "SBRWBRRBWRBS",
      "SBRBRRRRBRBS",
      "SBBRCCCCRBBS",
      "SBRRCWWCRRBS",
      "SSBBRRRRBBSS",
      "SSBBBBBBBBSS",
      "SSSWWWWWWSSS",
      "SSSSSSSSSSSS"
    ]
  },
  {
    "level": 200,
    "sceneId": "genesis_singularity",
    "name": "终极要塞",
    "palette": {
      "C": "#60A5FA",
      "P": "#C084FC",
      "S": "#1C0E24",
      "W": "#FEF2F2",
      "Y": "#FDE047"
    },
    "grid": [
      "SWSWSWWSWSWS",
      "SYYYYYYYYYYS",
      "SYWWWWWWWWYS",
      "SYWPPPPPPWYS",
      "SYWPCCCCPWYS",
      "SYWPCWWCPWYS",
      "SYYYYYYYYYYS",
      "SYPSSPPSSPYS",
      "SYPSSPPSSPYS",
      "SYYYYYYYYYYS",
      "SWWWWWWWWWWS",
      "SSSSSSSSSSSS"
    ]
  }
];

export function getCampaignLevel(levelNumber: number): PixelArtLevelDef {
    const idx = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, levelNumber - 1));
    return CAMPAIGN_LEVELS[idx];
}
