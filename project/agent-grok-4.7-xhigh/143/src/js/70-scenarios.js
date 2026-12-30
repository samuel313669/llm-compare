(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;

  SR.applyScenario = function (id) {
    SR.state.scenario = id || "busy";
    SR.state.stats = { landings: 0, departures: 0, violations: 0, ta: 0, ra: 0, stormHits: 0, commands: 0 };
    SR.state.score = 100;
    SR.state.grade = "S";
    SR.state.log = [];
    SR.conflicts = [];
    SR.seedTraffic();
    if (SR.state.scenario === "storm") {
      SR.seedStorms(true);
      SR.setWind(250, 16, 240, 36);
      SR.logAtc("场景：强雷暴绕飞高压，注意引导航空器避开红色回波");
    } else if (SR.state.scenario === "emerg") {
      SR.seedStorms(false);
      SR.setWind(270, 10, 260, 24);
      SR.injectEmergency("CCA1208", "MAYDAY");
      SR.injectEmergency("CES532", "PANPAN");
      SR.logAtc("场景：双跑道紧急迫降演练，优先排序 MAYDAY / PAN-PAN");
    } else {
      SR.seedStorms(false);
      SR.setWind(280, 12, 265, 28);
      SR.logAtc("场景：日常繁忙进离场");
    }
    const sel = document.getElementById("scenarioSelect");
    if (sel) sel.value = SR.state.scenario;
  };

  SR.setScenario = function (id) {
    SR.applyScenario(id);
    return SR.state.scenario;
  };
})(window);
