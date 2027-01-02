(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  function st(id, name, x, y, type) {
    return { id: id, name: name, x: x, y: y, type: type, waiting: 0, boarded: 0, alighted: 0 };
  }

  function ln(id, name, color, stations, loop) {
    return {
      id: id,
      name: name,
      color: color,
      stations: stations.slice(),
      loop: !!loop,
      branch: false,
      consist: 6,
      trainTarget: 4,
    };
  }

  MC.SCENARIOS = {
    xinggang: {
      id: "xinggang",
      name: "星港都会",
      blurb: "跨河都会骨干网",
      riverName: "星河",
      river: [
        { x: -1, y: 9.35 },
        { x: 3.2, y: 9.55 },
        { x: 7.4, y: 9.15 },
        { x: 11.6, y: 9.7 },
        { x: 16.2, y: 9.4 },
        { x: 20, y: 9.65 },
      ],
      parks: [
        { name: "港湾公园", x: 4.2, y: 1.4, r: 1.3 },
        { name: "滨江绿地", x: 2.1, y: 12.2, r: 1.15 },
        { name: "南湾湿地", x: 9.4, y: 12.6, r: 1.2 },
      ],
      districts: [
        { name: "北岸城区", x: 8.2, y: 4.2, w: 10.5, h: 5.2 },
        { name: "南岸新区", x: 8.4, y: 12.6, w: 10.8, h: 5.4 },
        { name: "大学城", x: 8.0, y: 4.6, w: 3.2, h: 2.2 },
        { name: "临空经济区", x: 10.6, y: 15.2, w: 6.4, h: 2.4 },
        { name: "东部港区", x: 15.4, y: 7.6, w: 4.2, h: 4.4 },
      ],
      bridges: [
        { name: "星河隧道", x: 8, y: 9.5 },
        { name: "西河桥", x: 5, y: 9.5 },
        { name: "东港桥", x: 14, y: 9.5 },
      ],
      stations: [
        st("gwy", "港湾公园", 5, 2, "residential"),
        st("bs", "北山", 8, 2, "residential"),
        st("kjy", "科技园", 11, 2, "campus"),
        st("dmt", "东码头", 14, 2, "residential"),
        st("xmt", "西码头", 2, 5, "residential"),
        st("bh", "北环", 5, 5, "residential"),
        st("dxc", "大学城", 8, 5, "campus"),
        st("dh", "东环", 11, 5, "commercial"),
        st("hzzx", "会展中心", 14, 5, "commercial"),
        st("xg", "西港", 2, 8, "residential"),
        st("xhx", "星河西", 5, 8, "commercial"),
        st("zygc", "中央广场", 8, 8, "hub"),
        st("szf", "市政府", 11, 8, "commercial"),
        st("dg", "东港", 14, 8, "residential"),
        st("xing", "新港", 17, 8, "residential"),
        st("bj", "滨江", 2, 11, "residential"),
        st("nhx", "南环西", 5, 11, "residential"),
        st("nw", "南湾", 8, 11, "residential"),
        st("nhd", "南环东", 11, 11, "residential"),
        st("nz", "南站", 14, 11, "hub"),
        st("whg", "文化宫", 5, 15, "campus"),
        st("jc", "星港机场", 8, 15, "airport"),
        st("lk", "临空", 11, 15, "residential"),
        st("wly", "物流园", 14, 15, "commercial"),
      ],
      lines: [
        ln("l1", "1号线 赤霞线", "#d64545", ["xg", "xhx", "zygc", "szf", "dg", "xing"], false),
        ln("l2", "2号线 沧澜线", "#2f6fdb", ["gwy", "bs", "dxc", "zygc", "nw", "jc"], false),
        ln("l3", "3号线 环城线", "#2f9e6b", ["bh", "dxc", "dh", "nhd", "nw", "nhx"], true),
        ln("l4", "4号线 金湾线", "#e09a2b", ["bj", "xmt", "bh", "xhx", "zygc", "nw", "whg"], false),
        ln("l5", "5号线 临空快线", "#8a5ad6", ["kjy", "dmt", "hzzx", "dg", "nz", "wly", "lk", "jc"], false),
      ],
    },
    shuangjiang: {
      id: "shuangjiang",
      name: "双江拥堵诊断图",
      blurb: "双河夹城高负荷诊断",
      riverName: "双江",
      river: [
        { x: -1, y: 6.4 },
        { x: 4, y: 6.7 },
        { x: 9, y: 6.2 },
        { x: 14, y: 6.8 },
        { x: 20, y: 6.5 },
      ],
      river2: [
        { x: -1, y: 12.3 },
        { x: 5, y: 12.0 },
        { x: 10, y: 12.6 },
        { x: 15, y: 12.1 },
        { x: 20, y: 12.4 },
      ],
      parks: [
        { name: "江心洲", x: 9.2, y: 9.3, r: 1.4 },
        { name: "北堤公园", x: 3.4, y: 3.2, r: 1.1 },
      ],
      districts: [
        { name: "江北商务", x: 9, y: 3.6, w: 11, h: 4.2 },
        { name: "江心换乘核", x: 9, y: 9.3, w: 6.5, h: 3.4 },
        { name: "江南居住带", x: 9, y: 15.2, w: 11, h: 3.8 },
      ],
      bridges: [
        { name: "北江桥", x: 9, y: 6.5 },
        { name: "南江桥", x: 9, y: 12.3 },
        { name: "西汊桥", x: 4, y: 6.5 },
      ],
      stations: [
        st("bjz", "北郊", 4, 2, "residential"),
        st("bjsw", "江北商务", 9, 2, "commercial"),
        st("dx", "东校", 14, 2, "campus"),
        st("xdk", "西堤口", 4, 5, "residential"),
        st("bjh", "北江汇", 9, 5, "hub"),
        st("djk", "东江口", 14, 5, "commercial"),
        st("xhz", "西汊洲", 4, 8, "residential"),
        st("jxz", "江心洲", 9, 8, "hub"),
        st("dzh", "东洲", 14, 8, "commercial"),
        st("njh", "南江汇", 9, 11, "hub"),
        st("xja", "西江南", 4, 11, "residential"),
        st("dja", "东江南", 14, 11, "residential"),
        st("nz2", "南站", 6, 14, "hub"),
        st("jn", "江南里", 9, 14, "residential"),
        st("jc2", "双江机场", 14, 14, "airport"),
        st("wl", "物流港", 17, 8, "commercial"),
        st("gk", "高新区", 17, 5, "campus"),
        st("nl", "南里", 12, 16, "residential"),
        st("xl", "西里", 2, 8, "residential"),
        st("bl", "北里", 12, 2, "residential"),
        st("zx", "中心医院", 6, 8, "commercial"),
        st("ty", "体育中心", 12, 8, "commercial"),
      ],
      lines: [
        ln("d1", "诊断1号线", "#d64545", ["xl", "xhz", "zx", "jxz", "ty", "dzh", "wl"], false),
        ln("d2", "诊断2号线", "#2f6fdb", ["bjsw", "bjh", "jxz", "njh", "jn", "nl", "jc2"], false),
        ln("d3", "诊断3号线", "#2f9e6b", ["bjz", "xdk", "xhz", "xja", "nz2"], false),
        ln("d4", "诊断4号线", "#e09a2b", ["bl", "dx", "djk", "dzh", "dja", "jc2"], false),
        ln("d5", "诊断环线", "#8a5ad6", ["bjh", "djk", "gk", "dzh", "ty", "jxz", "zx", "xhz", "xdk"], true),
      ],
    },
    huanxing: {
      id: "huanxing",
      name: "环形机场快线网",
      blurb: "环线加放射机场快线",
      riverName: "环浦",
      river: [
        { x: -1, y: 10.8 },
        { x: 4.5, y: 11.2 },
        { x: 9.5, y: 10.6 },
        { x: 14.5, y: 11.1 },
        { x: 20, y: 10.7 },
      ],
      parks: [
        { name: "中央公园", x: 9, y: 7.2, r: 1.5 },
        { name: "空港绿地", x: 15.2, y: 14.4, r: 1.1 },
      ],
      districts: [
        { name: "环城核心", x: 9, y: 7.2, w: 8.4, h: 6.2 },
        { name: "北部居住", x: 9, y: 2.6, w: 10, h: 3.2 },
        { name: "空港新城", x: 14.8, y: 14.6, w: 5.2, h: 2.8 },
      ],
      bridges: [
        { name: "环浦桥", x: 9, y: 10.9 },
        { name: "空港桥", x: 14, y: 10.9 },
      ],
      stations: [
        st("n1", "北门", 9, 2, "residential"),
        st("n2", "东北里", 13, 3, "residential"),
        st("n3", "西北里", 5, 3, "residential"),
        st("e1", "东门", 15, 7, "commercial"),
        st("w1", "西门", 3, 7, "commercial"),
        st("c1", "环心", 9, 7, "hub"),
        st("c2", "博物馆", 9, 5, "campus"),
        st("c3", "歌剧院", 12, 7, "commercial"),
        st("c4", "图书馆", 6, 7, "campus"),
        st("s1", "南门", 9, 12, "residential"),
        st("s2", "东南里", 13, 11, "residential"),
        st("s3", "西南里", 5, 11, "residential"),
        st("a1", "空港新城", 15, 14, "commercial"),
        st("a2", "空港枢纽", 17, 16, "airport"),
        st("h1", "会展北", 12, 4, "commercial"),
        st("h2", "会展南", 12, 10, "commercial"),
        st("u1", "理工大", 6, 4, "campus"),
        st("u2", "医学园", 6, 10, "campus"),
        st("p1", "港前", 15, 10, "hub"),
        st("p2", "货运北", 17, 7, "commercial"),
        st("r1", "环北", 9, 4, "residential"),
        st("r2", "环南", 9, 10, "residential"),
      ],
      lines: [
        ln("r", "环城快线", "#d64545", ["n1", "n2", "e1", "p1", "s2", "s1", "s3", "w1", "n3"], true),
        ln("x", "十字1号线", "#2f6fdb", ["n1", "r1", "c2", "c1", "r2", "s1"], false),
        ln("y", "十字2号线", "#2f9e6b", ["u2", "c4", "c1", "c3", "e1", "p2"], false),
        ln("k", "机场快线", "#8a5ad6", ["c1", "h2", "p1", "a1", "a2"], false),
        ln("b", "学园支线", "#e09a2b", ["u1", "c2", "h1", "n2"], false),
      ],
    },
  };

  MC.loadScenario = function (id, keepCamera) {
    const src = MC.SCENARIOS[id] || MC.SCENARIOS.xinggang;
    const net = MC.clone(src);
    net.stations.forEach(function (s) {
      s.waiting = 0;
      s.boarded = 0;
      s.alighted = 0;
    });
    MC.state.scenarioId = net.id;
    MC.state.network = net;
    MC.state.selectedLineId = net.lines[0] ? net.lines[0].id : null;
    MC.state.selectedStationId = null;
    MC.state.history = [];
    MC.state.future = [];
    MC.state.focus = null;
    if (MC.resetSim) MC.resetSim();
    if (!keepCamera && MC.canvasEl) MC.fitCamera(MC.canvasEl);
  };

  MC.routeBetween = function (fromId, toId) {
    const stations = MC.stationMap();
    const a = stations[fromId];
    const b = stations[toId];
    if (!a || !b) return [];
    return MC.octilinearPair(a, b);
  };

  MC.rebuildStationIndex = function () {
    const used = Object.create(null);
    (MC.state.network.lines || []).forEach(function (line) {
      line.stations = line.stations.filter(function (id) {
        return MC.state.network.stations.some(function (s) { return s.id === id; });
      });
      line.stations.forEach(function (id) { used[id] = true; });
    });
  };
})(window);
