# -*- coding: utf-8 -*-
"""Build the embedded star catalog, constellation lines and Messier data.

Reads the public HYG v4.1 star table from .tmp/hygdata_v41.csv and writes
src/catalog.js. The generated file is concatenated into the single-file HTML
by tools/build.py. No network or external data is required at runtime.
"""
from __future__ import annotations
import csv
import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HYG = ROOT / ".tmp" / "hygdata_v41.csv"
OUT = ROOT / "src" / "catalog.js"

D2R = math.pi / 180.0

# ---------------------------------------------------------------------------
# Chinese names for well-known stars
# ---------------------------------------------------------------------------
ZH = {
    "Sirius": "天狼星", "Canopus": "老人星", "Arcturus": "大角星",
    "Rigil Kentaurus": "南门二", "Vega": "织女星", "Capella": "五车二",
    "Rigel": "参宿七", "Procyon": "南河三", "Achernar": "水委一",
    "Betelgeuse": "参宿四", "Hadar": "马腹一", "Altair": "牛郎星",
    "Acrux": "十字架二", "Aldebaran": "毕宿五", "Spica": "角宿一",
    "Antares": "心宿二", "Pollux": "北河三", "Fomalhaut": "北落师门",
    "Mimosa": "十字架三", "Deneb": "天津四", "Toliman": "南门二 B",
    "Regulus": "轩辕十四", "Castor": "北河二", "Gacrux": "十字架一",
    "Bellatrix": "参宿五", "Alnilam": "参宿二", "Alnitak": "参宿一",
    "Alioth": "玉衡", "Dubhe": "天枢", "Alkaid": "摇光",
    "Polaris": "北极星", "Algieba": "轩辕十二", "Saiph": "参宿六",
    "Denebola": "五帝座一", "Mizar": "开阳", "Alcor": "辅",
    "Schedar": "王良四", "Caph": "王良一", "Mintaka": "参宿三",
    "Merak": "天璇", "Phecda": "天玑", "Megrez": "天权",
    "Alpheratz": "壁宿二", "Mirach": "奎宿九", "Almach": "天大将军一",
    "Hamal": "娄宿三", "Sheratan": "娄宿一", "Mirfak": "天船三",
    "Algol": "大陵五", "Elnath": "五车五", "Alhena": "井宿三",
    "Alcyone": "昴宿六", "Tarazed": "河鼓三", "Alshain": "河鼓一",
    "Sadr": "天津一", "Albireo": "辇道增七", "Sheliak": "渐台二",
    "Sulafat": "渐台三", "Rasalhague": "侯", "Cih": "策",
    "Mirzam": "军市一", "Adhara": "弧矢七", "Wezen": "弧矢一",
    "Aludra": "弧矢二", "Gomeisa": "南河二", "Kochab": "北极二",
    "Pherkad": "北极一", "Alphard": "星宿一", "Zubenelgenubi": "氐宿一",
    "Zubeneschamali": "氐宿四", "Nunki": "斗宿四", "Kaus Australis": "箕宿三",
    "Algenib": "壁宿一", "Markab": "室宿一", "Scheat": "室宿二",
    "Diphda": "土司空", "Thuban": "右枢", "Eltanin": "天棓四",
    "Meissa": "觜宿一", "Mebsuta": "井宿五", "Maia": "昴宿四",
    "Electra": "昴宿一", "Merope": "昴宿五", "Taygeta": "昴宿二",
    "Ain": "毕宿一", "Prima Hyadum": "毕宿四", "Chamukuy": "毕宿三",
    "Menkar": "天囷一", "Ruchbah": "阁道三", "Segin": "阁道二",
    "Ruchbah": "阁道三", "Almach": "天大将军一",
}

# ---------------------------------------------------------------------------
# 24 constellations with stick-figure lines (Bayer keys resolved from HYG)
# ---------------------------------------------------------------------------
CONS = [
    ("UMa", "大熊座", "Ursa Major", "北斗七星所在的北天大型星座；从勺口天璇、天枢延长约五倍距离可找到北极星。", [
        ("Alp", "Bet"), ("Bet", "Gam"), ("Gam", "Del"), ("Del", "Alp"),
        ("Del", "Eps"), ("Eps", "Zet"), ("Zet", "Eta"),
        ("Bet", "Psi"), ("Psi", "Mu"), ("Gam", "Chi"), ("Chi", "Nu"),
    ]),
    ("UMi", "小熊座", "Ursa Minor", "北极星位于尾端，其地平高度近似等于观测者所在纬度；南极地区则沉入地平线。", [
        ("Alp", "Del"), ("Del", "Eps"), ("Eps", "Zet"), ("Zet", "Bet"),
        ("Bet", "Gam"), ("Gam", "Eta"), ("Eta", "Zet"),
    ]),
    ("Ori", "猎户座", "Orion", "冬季星空的旗舰：参宿四与参宿七分列两肩，三星腰带指向天狼星，佩剑处是 M42 大星云。", [
        ("Bet", "Alp"), ("Alp", "Gam"), ("Gam", "Lam"), ("Lam", "Alp"),
        ("Gam", "Del"), ("Del", "Eps"), ("Eps", "Zet"), ("Zet", "Alp"),
        ("Zet", "Kap"), ("Bet", "Del"), ("Bet", "Kap"),
    ]),
    ("Cas", "仙后座", "Cassiopeia", "明亮的 W 形星座，秋夜可利用它和北极星连线的中点来定位北天极。", [
        ("Bet", "Alp"), ("Alp", "Gam"), ("Gam", "Del"), ("Del", "Eps"),
    ]),
    ("Cyg", "天鹅座", "Cygnus", "北十字与夏季大三角的天津四；银河从天鹅翅膀之间穿过，辇道增七是著名的金蓝双星。", [
        ("Alp", "Gam"), ("Gam", "Bet"), ("Eps", "Gam"), ("Gam", "Del"),
    ]),
    ("Lyr", "天琴座", "Lyra", "织女星、渐台二与渐台三构成小平行四边形；织女星旁是行星状星云 M57。", [
        ("Alp", "Zet"), ("Zet", "Del"), ("Del", "Gam"), ("Gam", "Bet"), ("Bet", "Zet"),
    ]),
    ("Aql", "天鹰座", "Aquila", "牛郎星（河鼓二）居中，两侧河鼓一、河鼓三像扁担；牛郎星与织女星隔着银河相望。", [
        ("Gam", "Alp"), ("Alp", "Bet"), ("Alp", "Del"), ("Del", "Lam"),
        ("Lam", "Zet"), ("Zet", "Eps"), ("Alp", "Zet"), ("Alp", "The"), ("The", "Eta"),
    ]),
    ("Sco", "天蝎座", "Scorpius", "黄道星座；红色心宿二位于蝎子心脏，弯曲蝎尾没入南方低空，银河中心方向就在附近。", [
        ("Bet", "Del"), ("Del", "Pi"), ("Pi", "Sig"), ("Sig", "Alp"),
        ("Alp", "Tau"), ("Tau", "Eps"), ("Eps", "Mu"), ("Mu", "Zet"),
        ("Zet", "Eta"), ("Alp", "The"),
    ]),
    ("Sgr", "人马座", "Sagittarius", "茶壶状星群位于银河最明亮的银心方向；M8 礁湖星云、M20 三叶星云都在这一带。", [
        ("Del", "Eps"), ("Del", "Lam"), ("Del", "Gam"), ("Gam", "Eps"),
        ("Eps", "Sig"), ("Sig", "Phi"), ("Phi", "Lam"), ("Sig", "Zet"),
    ]),
    ("Leo", "狮子座", "Leo", "春季星空代表；轩辕十四领衔的镰刀形狮头与五帝座一组成的狮身清晰可辨。", [
        ("Alp", "Eta"), ("Eta", "Gam"), ("Gam", "Zet"), ("Zet", "Mu"),
        ("Mu", "Eps"), ("Gam", "Bet"), ("Bet", "Del"), ("Del", "The"), ("The", "Gam"),
    ]),
    ("Gem", "双子座", "Gemini", "北河二与北河三像两位并肩的双生子；冬季可在猎户座东北方找到它们。", [
        ("Alp", "Bet"), ("Alp", "Tau"), ("Tau", "Eps"), ("Eps", "Mu"),
        ("Mu", "Eta"), ("Bet", "Del"), ("Del", "Gam"), ("Del", "Zet"), ("Zet", "Eps"),
    ]),
    ("Tau", "金牛座", "Taurus", "毕宿五与毕星团构成 V 形牛脸，昴星团 M45 位于其西北；两根长角伸向五车五与天关。", [
        ("Gam", "Del"), ("Del", "Eps"), ("Eps", "Alp"), ("Alp", "The"), ("The", "Gam"),
        ("Alp", "Zet"), ("Zet", "Bet"),
    ]),
    ("And", "仙女座", "Andromeda", "壁宿二与飞马座共用；奎宿九旁可找到肉眼可见的 M31 仙女座星系。", [
        ("Alp", "Del"), ("Del", "Pi"), ("Pi", "Bet"), ("Bet", "Gam"),
    ]),
    ("Peg", "飞马座", "Pegasus", "秋季四边形是认星的起点：室宿一、室宿二、壁宿一与仙女座壁宿二围成巨大方框。", [
        ("And:Alp", "Bet"), ("Bet", "Alp"), ("Alp", "Gam"), ("Gam", "And:Alp"),
        ("Alp", "Zet"), ("Zet", "The"), ("The", "Eps"),
    ]),
    ("CMa", "大犬座", "Canis Major", "天狼星是全天最亮恒星；弧矢七、弧矢一与弧矢二在南方低空排成犬身。", [
        ("Bet", "Alp"), ("Alp", "Iot"), ("Iot", "Del"), ("Del", "Omi"),
        ("Del", "Eps"), ("Del", "Eta"), ("Eps", "Sig"),
    ]),
    ("CMi", "小犬座", "Canis Minor", "南河三与南河二组成简洁的双星连线；南河三与天狼星、参宿四组成冬季大三角。", [
        ("Alp", "Bet"),
    ]),
    ("Aur", "御夫座", "Auriga", "五车二是北天明亮黄色巨星；五边形星群与金牛座共享的五车五相连。", [
        ("Alp", "Bet"), ("Bet", "The"), ("The", "Tau:Bet"), ("Tau:Bet", "Iot"),
        ("Iot", "Eps"), ("Eps", "Alp"), ("Alp", "Iot"),
    ]),
    ("Boo", "牧夫座", "Boötes", "大角星是春季大三角最亮顶点；梗河一、右摄提增一等构成风筝形星群。", [
        ("Alp", "Rho"), ("Rho", "Gam"), ("Gam", "Bet"), ("Bet", "Del"),
        ("Del", "Eps"), ("Eps", "Alp"),
    ]),
    ("Vir", "室女座", "Virgo", "角宿一是蓝白色一等星；斗宿方向的后发座星系团是深空巡天的富矿。", [
        ("Alp", "Zet"), ("Zet", "Gam"), ("Gam", "Del"), ("Del", "Eps"),
        ("Eps", "Zet"), ("Alp", "Gam"), ("Gam", "Bet"), ("Bet", "Eta"),
    ]),
    ("Cru", "南十字座", "Crux", "南半球标志性星座，十字架二、十字架三、十字架一与十字架四组成紧凑十字；北纬大部分地区不可见。", [
        ("Alp", "Gam"), ("Bet", "Del"),
    ]),
    ("Per", "英仙座", "Perseus", "大陵五是有名的食变星；天船三与奎宿增一带位于银河之中，冬季夜空清晰。", [
        ("Gam", "Eta"), ("Gam", "Alp"), ("Alp", "Del"), ("Del", "Eps"),
        ("Eps", "Zet"), ("Alp", "Bet"), ("Bet", "Rho"),
    ]),
    ("Oph", "蛇夫座", "Ophiuchus", "横跨天赤道的黄道星座，侯与宗正一等构成屋脊形；夏季银河从星座中穿过。", [
        ("Alp", "Eps"), ("Eps", "Del"), ("Del", "Zet"), ("Zet", "Eta"),
        ("Eta", "The"), ("The", "Alp"), ("Alp", "Bet"), ("Bet", "Gam"),
    ]),
    ("Ari", "白羊座", "Aries", "黄道第一宫所在方向；娄宿三、娄宿一与娄宿增六组成短小弯折的连线。", [
        ("Alp", "Bet"), ("Bet", "Gam"),
    ]),
    ("Cep", "仙王座", "Cepheus", "北极附近的王冠形星座，造父一（Delta Cep）是造父变星的原型星。", [
        ("Alp", "Bet"), ("Bet", "Gam"), ("Gam", "Iot"), ("Iot", "Zet"),
        ("Zet", "Alp"), ("Alp", "Gam"),
    ]),
]

# ---------------------------------------------------------------------------
# Messier / famous deep-sky objects (J2000)
# fields: cat, zh, en, raDeg, decDeg, mag, major', minor', pa, distLy, distLabel,
#         kind, typeZh, style, note
# ---------------------------------------------------------------------------
DSO = [
    ("M1", "蟹状星云", "Crab Nebula", 83.633, 22.015, 8.4, 7, 5, 0, 6500, "约 6,500 光年", "snr", "超新星遗迹", "crab",
     "公元 1054 年超新星爆发留下的遗迹，内部有一颗高速自转的脉冲星，是梅西耶星表第一号天体。"),
    ("M2", "M2 球状星团", "Messier 2", 323.363, -0.823, 6.3, 16, 16, 0, 37500, "约 3.75 万光年", "globular", "球状星团", "globular",
     "宝瓶座中的致密球状星团，包含数十万颗老年恒星，小口径望远镜中呈边缘柔和的亮斑。"),
    ("M3", "M3 球状星团", "Messier 3", 205.548, 28.377, 6.2, 18, 18, 0, 33900, "约 3.39 万光年", "globular", "球状星团", "globular",
     "猎犬座北部的富球状星团，拥有大量变星，是北天观测条件最好的球状星团之一。"),
    ("M4", "M4 球状星团", "Messier 4", 245.897, -26.526, 5.6, 36, 36, 0, 7200, "约 7,200 光年", "globular", "球状星团", "globular_loose",
     "天蝎座心宿二以西的松散球状星团，距离很近，高倍下可分辨中央区域的个别恒星。"),
    ("M5", "M5 球状星团", "Messier 5", 229.638, 2.081, 5.6, 23, 23, 0, 24500, "约 2.45 万光年", "globular", "球状星团", "globular",
     "巨蛇座中的壮观球状星团，核心高度凝聚，视直径约 23 角分。"),
    ("M6", "蝴蝶星团", "Butterfly Cluster", 265.083, -32.250, 4.2, 25, 25, 0, 1600, "约 1,600 光年", "open", "疏散星团", "butterfly",
     "天蝎座尾部形似蝴蝶的疏散星团，亮星多呈蓝白色，10× 目镜中即可看到蝴蝶展翅的轮廓。"),
    ("M7", "托勒密星团", "Ptolemy Cluster", 268.463, -34.793, 3.3, 80, 80, 0, 980, "约 980 光年", "open", "疏散星团", "ptolemy",
     "天蝎座尾钩处的大而明亮的疏散星团，肉眼可见，低倍目镜中如同一把碎钻。"),
    ("M8", "礁湖星云", "Lagoon Nebula", 270.904, -24.383, 6.0, 90, 40, 20, 4100, "约 4,100 光年", "emission", "发射星云", "lagoon",
     "人马座中的恒星形成区，被暗尘埃带分成两部分；低倍可见亮云与嵌入的疏散星团 NGC 6530。"),
    ("M11", "野鸭星团", "Wild Duck Cluster", 282.766, -6.270, 5.8, 14, 14, 0, 6200, "约 6,200 光年", "open", "疏散星团", "wildduck",
     "盾牌座中致密的疏散星团，亮星排列如成群飞行的野鸭，高倍下可见楔形星列。"),
    ("M13", "武仙座球状星团", "Hercules Cluster", 250.421, 36.461, 5.8, 20, 20, 0, 22200, "约 2.22 万光年", "globular", "球状星团", "globular",
     "北天最著名的球状星团，约 30 万颗恒星聚集在直径百余光年的球体内；60× 以上开始露出颗粒感。"),
    ("M15", "飞马座球状星团", "Messier 15", 322.493, 12.167, 6.2, 18, 18, 0, 33500, "约 3.35 万光年", "globular", "球状星团", "globular_core",
     "飞马座中的高密度球状星团，核心极为凝聚，可能含有中等质量黑洞。"),
    ("M16", "鹰星云", "Eagle Nebula", 274.700, -13.806, 6.0, 7, 7, 0, 5700, "约 5,700 光年", "emission", "发射星云", "eagle",
     "巨蛇座中的恒星摇篮，哈勃望远镜著名的“创生之柱”就位于其中；目镜中呈小巧的羽状亮斑。"),
    ("M17", "欧米伽星云", "Omega Nebula", 275.200, -16.170, 6.0, 11, 11, 25, 5500, "约 5,500 光年", "emission", "发射星云", "omega",
     "人马座中明亮的发射星云，因形似希腊字母 Ω 或天鹅颈而得名，高倍下可见弯曲的亮脊。"),
    ("M20", "三叶星云", "Trifid Nebula", 270.596, -23.030, 6.3, 28, 28, 0, 4100, "约 4,100 光年", "emission", "发射星云", "trifid",
     "礁湖星云附近的复合星云，三条暗尘埃带将其分成三叶；目镜中可见粉红亮云与淡蓝反射晕。"),
    ("M22", "人马座球状星团", "Messier 22", 279.100, -23.900, 5.1, 32, 32, 0, 10600, "约 1.06 万光年", "globular", "球状星团", "globular_loose",
     "银河中心方向明亮而松散的球状星团，亮度足以在低倍目镜中呈现大片星尘。"),
    ("M27", "哑铃星云", "Dumbbell Nebula", 299.901, 22.721, 7.5, 8, 6, 0, 1360, "约 1,360 光年", "planetary", "行星状星云", "dumbbell",
     "狐狸座中的行星状星云，两个明亮的瓣构成哑铃形，是业余望远镜目镜里最易辨认的行星状星云之一。"),
    ("M31", "仙女座星系", "Andromeda Galaxy", 10.685, 41.269, 3.4, 178, 63, 35, 2540000, "约 254 万光年", "galaxy", "旋涡星系", "andromeda",
     "银河系所在本星系群中最大的旋涡星系，也是肉眼可见的最遥远天体；高倍目镜下可见明亮核心、尘埃带及伴星系 M32、M110。"),
    ("M33", "三角座星系", "Triangulum Galaxy", 23.462, 30.660, 5.7, 73, 45, 23, 2730000, "约 273 万光年", "galaxy", "旋涡星系", "triangulum",
     "本星系群第三大星系，正面朝向地球；表面亮度较低，暗夜和低倍目镜中才能看到松散旋臂。"),
    ("M42", "猎户座大星云", "Orion Nebula", 83.822, -5.391, 4.0, 85, 60, 0, 1344, "约 1,344 光年", "emission", "发射星云", "orion",
     "距离最近的大型恒星形成区，肉眼即见；目镜中亮云舒展开来，中央四合星（梯形星团）照亮整个空腔。"),
    ("M44", "鬼星团", "Beehive Cluster", 130.100, 19.980, 3.7, 95, 95, 0, 577, "约 577 光年", "open", "疏散星团", "beehive",
     "巨蟹座中心的蜂巢状疏散星团，由数十颗偏黄白的恒星组成，双筒或低倍目镜下最为壮观。"),
    ("M45", "昴星团", "Pleiades", 56.850, 24.117, 1.6, 110, 110, 0, 444, "约 444 光年", "open", "疏散星团", "pleiades",
     "金牛座中的七姐妹星团，蓝色年轻亮星浸在反射星云中；低倍目镜中星点疏密有致，广角下可见淡淡蓝雾。"),
    ("M51", "涡状星系", "Whirlpool Galaxy", 202.470, 47.195, 8.4, 11, 7, 163, 23000000, "约 2,300 万光年", "galaxy", "旋涡星系", "whirlpool",
     "猎犬座中与伴星系 NGC 5195 相互作用的经典正面旋涡星系，60× 以上可辨认两条旋臂与连接的桥。"),
    ("M57", "环状星云", "Ring Nebula", 283.396, 33.029, 8.8, 1.4, 1.0, 0, 2570, "约 2,570 光年", "planetary", "行星状星云", "ring",
     "天琴座中一颗类太阳恒星抛出的外层气体，形似烟圈；60×–120× 下中央暗孔与青绿色亮环清晰可见。"),
    ("M63", "向日葵星系", "Sunflower Galaxy", 198.955, 42.030, 8.6, 12.6, 8, 105, 29000000, "约 2,900 万光年", "galaxy", "旋涡星系", "sunflower",
     "猎犬座中的絮状旋涡星系，旋臂细碎如向日葵花瓣，高倍目镜下呈椭圆形斑驳光晕。"),
    ("M64", "黑眼星系", "Black Eye Galaxy", 194.180, 21.680, 8.5, 10, 5, 115, 17000000, "约 1,700 万光年", "galaxy", "旋涡星系", "blackeye",
     "后发座中的高表面亮度星系，明亮核心旁有一条显著的暗尘埃带，像一只黑色的眼睛。"),
    ("M78", "M78 反射星云", "Messier 78", 86.690, 0.080, 8.3, 8, 8, 0, 1350, "约 1,350 光年", "reflection", "反射星云", "m78",
     "猎户座中的蓝色反射星云，被年轻恒星照亮的尘埃呈淡蓝白色，高倍下可见两片相邻的云团。"),
    ("M81", "波德星系", "Bode's Galaxy", 148.888, 69.065, 6.9, 27, 14, 157, 11800000, "约 1,180 万光年", "galaxy", "旋涡星系", "bode",
     "大熊座北部明亮的旋涡星系，与 M82 组成著名的星系对；暗夜下低倍可见椭圆光晕与明亮核心。"),
    ("M82", "雪茄星系", "Cigar Galaxy", 148.967, 69.680, 8.4, 11, 5, 65, 12000000, "约 1,200 万光年", "galaxy", "星暴星系", "cigar",
     "侧向面对地球的星暴星系，因剧烈恒星形成而从盘面喷出物质，目镜中像一支细长的雪茄。"),
    ("M97", "猫头鹰星云", "Owl Nebula", 168.699, 55.019, 9.9, 3.4, 3.3, 0, 2030, "约 2,030 光年", "planetary", "行星状星云", "owl",
     "大熊座中的行星状星云，圆盘上的两个暗区像猫头鹰的眼睛，需要较高倍率与耐心观测。"),
    ("M101", "风车星系", "Pinwheel Galaxy", 210.802, 54.349, 7.9, 29, 27, 25, 21000000, "约 2,100 万光年", "galaxy", "旋涡星系", "pinwheel",
     "大熊座中正面朝向的宏大旋涡星系，旋臂不对称；目镜中呈低表面亮度的圆形雾斑。"),
    ("M104", "草帽星系", "Sombrero Galaxy", 190.000, -11.623, 8.0, 9, 4, 90, 31000000, "约 3,100 万光年", "galaxy", "旋涡星系", "sombrero",
     "室女座中几乎侧向的星系，明亮核球与浓密尘埃带构成草帽形状，是深空中最具辨识度的天体之一。"),
    ("M106", "M106 旋涡星系", "Messier 106", 184.740, 47.300, 8.4, 19, 8, 150, 23700000, "约 2,370 万光年", "galaxy", "旋涡星系", "m106",
     "猎犬座中的旋涡星系，核心异常明亮，旋臂带有不寻常的额外气体臂。"),
    ("M35", "M35 疏散星团", "Messier 35", 92.250, 24.330, 5.3, 28, 28, 0, 2800, "约 2,800 光年", "open", "疏散星团", "m35",
     "双子座足部的疏散星团，数十颗恒星散落在月球视直径大小的范围内。"),
    ("M36", "M36 疏散星团", "Messier 36", 84.070, 34.140, 6.3, 12, 12, 0, 4340, "约 4,340 光年", "open", "疏散星团", "m36",
     "御夫座中的年轻疏散星团，亮星排成疏松的星网，高倍目镜中清晰可数。"),
    ("M37", "M37 疏散星团", "Messier 37", 88.070, 32.550, 6.2, 24, 24, 0, 4500, "约 4,500 光年", "open", "疏散星团", "m37",
     "御夫座最富集的疏散星团，约 150 颗恒星中有一颗醒目的橙红色巨星。"),
    ("M38", "M38 疏散星团", "Messier 38", 82.180, 35.850, 7.3, 21, 21, 0, 4200, "约 4,200 光年", "open", "疏散星团", "m38",
     "御夫座中的疏散星团，星点排列成松散的十字或希腊字母 π 形。"),
    ("M87", "M87 椭圆星系", "Virgo A", 187.706, 12.391, 8.6, 8.3, 6.6, 0, 53500000, "约 5,350 万光年", "galaxy", "椭圆星系", "m87",
     "室女座星系团的核心巨椭圆星系，拥有被事件视界望远镜成像的超大质量黑洞与相对论性喷流。"),
]


def eq_to_gal_b(ra_deg: float, dec_deg: float) -> float:
    """Galactic latitude of J2000 equatorial coordinates."""
    ra, dec = ra_deg * D2R, dec_deg * D2R
    x = math.cos(dec) * math.cos(ra)
    y = math.cos(dec) * math.sin(ra)
    z = math.sin(dec)
    # galactic z axis expressed in equatorial frame
    gz_x, gz_y, gz_z = -0.8676661490, -0.1980763734, 0.4559837762
    return math.degrees(math.asin(max(-1, min(1, x * gz_x + y * gz_y + z * gz_z))))


def main():
    if not HYG.exists():
        raise SystemExit(f"Missing {HYG}; download HYG v4.1 first.")
    rows = []
    with HYG.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            try:
                ra_h = float(r["ra"])
                dec = float(r["dec"])
                mag = float(r["mag"])
                dist = float(r["dist"])
            except (ValueError, KeyError):
                continue
            proper = (r.get("proper") or "").strip()
            if proper == "Sol" or dist <= 0 or mag > 7.05:
                continue
            if not (0 <= ra_h < 24 and -90 <= dec <= 90):
                continue
            bv_raw = (r.get("ci") or "").strip()
            try:
                bv = float(bv_raw)
            except ValueError:
                bv = 0.65
            if not (-0.4 <= bv <= 3.5):
                bv = 0.65
            rows.append({
                "id": r["id"], "hip": (r["hip"] or "").strip(), "hd": (r["hd"] or "").strip(),
                "hr": (r["hr"] or "").strip(), "proper": proper, "ra": ra_h * 15.0,
                "dec": dec, "dist": dist, "mag": mag, "spect": (r["spect"] or "").strip(),
                "ci": bv, "bayer": (r["bayer"] or "").strip(), "con": (r["con"] or "").strip(),
                "flam": (r["flam"] or "").strip(),
            })

    # dedupe identical positions (companions share coordinates), keeping brightest
    best = {}
    for r in rows:
        key = (round(r["ra"], 3), round(r["dec"], 3))
        if key not in best or r["mag"] < best[key]["mag"]:
            best[key] = r
    allstars = list(best.values())

    def find_key(con, bayer):
        """Resolve a constellation star key like ('Cyg','Bet') -> star row."""
        cands = [r for r in allstars if r["con"] == con and
                 (r["bayer"] == bayer or r["bayer"].startswith(bayer + "-"))]
        if not cands:
            return None
        exact = [r for r in cands if r["bayer"] == bayer]
        pool = exact if exact else cands
        return min(pool, key=lambda r: r["mag"])

    required = {}
    missing = []

    def parse_key(con, raw):
        if ":" in raw:
            return tuple(raw.split(":", 1))
        return (con, raw)

    for con, zh, en, note, lines in CONS:
        for a_raw, b_raw in lines:
            for k in (parse_key(con, a_raw), parse_key(con, b_raw)):
                r = find_key(*k)
                if r is None:
                    missing.append(k)
                else:
                    required[k] = r
    if missing:
        raise SystemExit(f"Unresolved constellation star keys: {missing}")

    # selection ------------------------------------------------------------
    chosen = {}

    def add(r):
        chosen[(round(r["ra"], 4), round(r["dec"], 4))] = r

    for r in allstars:
        if r["mag"] <= 5.05:
            add(r)
    for r in allstars:
        if r["proper"] and r["mag"] <= 6.6:
            add(r)
    for r in required.values():
        add(r)
    # also every Bayer star in the 24 constellations down to mag 5.5 (rich stick figures)
    cons_ids = {c[0] for c in CONS}
    for r in allstars:
        if r["con"] in cons_ids and r["bayer"] and r["mag"] <= 5.6:
            add(r)

    base_count = len(chosen)
    # Add deterministic real faint field stars, weighted toward the galactic plane
    # and the bright end (5.1..7.0), to give Bortle 1 and the eyepiece real depth.
    rng = random.Random(20261231)
    pool = [r for r in allstars if 5.05 < r["mag"] <= 7.05 and
            (round(r["ra"], 4), round(r["dec"], 4)) not in chosen]
    scored = []
    for r in pool:
        b = eq_to_gal_b(r["ra"], r["dec"])
        weight = math.exp(-abs(b) / 8.5) * math.exp(-max(0.0, r["mag"] - 6.2) * 0.9)
        # weighted reservoir by score: more likely when weight high, but deterministic
        key = -math.log(max(1e-9, rng.random())) / max(0.015, weight)
        scored.append((key, r))
    scored.sort(key=lambda t: t[0])
    extra_target = 300
    for _, r in scored[:extra_target]:
        add(r)

    stars = sorted(chosen.values(), key=lambda r: r["mag"])
    print(f"catalog: base={base_count}, extra={len(stars) - base_count}, total={len(stars)}")
    assert len(stars) >= 600

    # assign indices
    idx_of = {id(r): i for i, r in enumerate(stars)}
    # keep original id map for exact objects from required
    def star_idx(r):
        return idx_of[id(r)]

    # catalogue rows --------------------------------------------------------
    catalog_rows = []
    for r in stars:
        spec = r["spect"]
        if not spec:
            # infer a coarse spectral class from B-V when HYG has no spectrum
            bv = r["ci"]
            cls = "O" if bv < -0.3 else "B" if bv < -0.02 else "A" if bv < 0.3 else "F" if bv < 0.58 else "G" if bv < 0.8 else "K" if bv < 1.4 else "M"
            spec = cls
        label = ""
        if r["hip"]:
            label = "HIP " + r["hip"]
        elif r["hd"]:
            label = "HD " + r["hd"]
        elif r["hr"]:
            label = "HR " + r["hr"]
        else:
            label = "HYG " + r["id"]
        zh = ZH.get(r["proper"], "")
        catalog_rows.append([
            round(r["ra"], 4), round(r["dec"], 4), round(r["mag"], 2),
            round(r["ci"], 3), round(r["dist"] * 3.26156, 2),
            r["bayer"], r["con"], r["proper"], zh, spec, label,
        ])

    # constellation lines ---------------------------------------------------
    const_out = []
    for con, zh, en, note, lines in CONS:
        line_idx = []
        for a_raw, b_raw in lines:
            a = required[parse_key(con, a_raw)]
            b = required[parse_key(con, b_raw)]
            line_idx.append([star_idx(a), star_idx(b)])
        alpha = required.get((con, "Alp"))
        anchor_rows = [required[parse_key(con, a_raw)] for a_raw, _ in lines] + [required[parse_key(con, b_raw)] for _, b_raw in lines]
        main_row = alpha or min(anchor_rows, key=lambda x: x["mag"])
        const_out.append({
            "id": con, "zh": zh, "en": en, "note": note, "lines": line_idx,
            "main": star_idx(main_row),
        })

    # DSO output ------------------------------------------------------------
    dso_out = []
    for (cat, zh, en, ra, dec, mag, major, minor, pa, dist_ly, dist_label,
         kind, type_zh, style, note) in DSO:
        dso_out.append({
            "id": cat, "zh": zh, "en": en, "ra": ra, "dec": dec, "mag": mag,
            "major": major, "minor": minor, "pa": pa, "distLy": dist_ly,
            "distLabel": dist_label, "kind": kind, "typeZh": type_zh,
            "style": style, "note": note,
        })

    payload = []
    payload.append("// ===== Embedded astronomical catalog (generated by tools/build_catalog.py) =====")
    payload.append("// Real J2000 positions, V magnitudes, B-V colours, distances and spectra from HYG v4.1;")
    payload.append("// constellation figures and Messier data are curated from standard J2000 references.")
    payload.append("const STAR_COLUMNS = ['ra','dec','mag','bv','distLy','bayer','con','proper','zh','spec','label'];")
    payload.append("const STAR_ROWS = " + json.dumps(catalog_rows, ensure_ascii=False, separators=(",", ":")) + ";")
    payload.append("const CONSTELLATIONS = " + json.dumps(const_out, ensure_ascii=False, separators=(",", ":")) + ";")
    payload.append("const DSO_LIST = " + json.dumps(dso_out, ensure_ascii=False, separators=(",", ":")) + ";")
    payload.append("const CATALOG_META = " + json.dumps({
        "stars": len(catalog_rows), "constellations": len(const_out), "dso": len(dso_out),
        "source": "HYG v4.1 (J2000) + curated IMO / Messier data",
    }, ensure_ascii=False) + ";")
    OUT.write_text("\n".join(payload) + "\n", encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes), constellations={len(const_out)}, dso={len(dso_out)}")
    # quick sanity examples
    for label in ("Sirius", "Betelgeuse", "Vega", "Polaris", "Acrux"):
        for i, r in enumerate(stars):
            if r["proper"] == label:
                print(" ", label, "idx", i, "ra", round(r["ra"], 3), "dec", round(r["dec"], 3), "mag", r["mag"], "ly", round(r["dist"] * 3.26156, 1))
                break


if __name__ == "__main__":
    main()
