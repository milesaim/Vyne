export interface Version {
  season: number;
  build: number;
  CL: string;
  lobby: string;
}

export default function getVersion(c: any): Version {
  let ver: Version = { season: 0, build: 0.0, CL: "0", lobby: "" };

  const ua = c.req.header("user-agent");
  if (ua) {
    let CL = "";
    try {
      let userAgentParts = ua.split("-");
      CL = userAgentParts[userAgentParts.length - 1].split(" ")[0].split(",")[0];
      if (Number.isNaN(Number(CL))) {
        let buildId = ua.split("-")[3]?.split(",")[0]?.split(" ")[0];
        if (!Number.isNaN(Number(buildId))) CL = buildId;
      }
    } catch {}

    let buildIndex = ua.indexOf("Release-");
    if (buildIndex !== -1) {
      try {
        let build = ua.substring(buildIndex + 8).split("-")[0];
        let buildP = build.split(".");
        ver.season = parseInt(buildP[0], 10);
        ver.build = parseFloat(`${buildP[0]}.${buildP[1]}${buildP[2]}`);
        ver.CL = CL;
        ver.lobby = `LobbySeason${ver.season}`;
      } catch {}
    } else {
      const clNum = Number(CL);
      if (!Number.isNaN(clNum) && clNum > 0) {
        if (clNum < 3724489) {
          ver.season = 0;
          ver.build = 0.0;
          ver.CL = CL;
          ver.lobby = "LobbySeason0";
        } else if (clNum <= 3790078) {
          ver.season = 1;
          ver.build = 1.0;
          ver.CL = CL;
          ver.lobby = "LobbySeason1";
        } else {
          ver.season = 2;
          ver.build = 2.0;
          ver.CL = CL;
          ver.lobby = "LobbySeason2";
        }
      }
    }
  }
  return ver;
}
