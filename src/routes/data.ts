import axios from "axios";
import getVersion from "../shared/utils/version";
import type { Hono } from "hono";

function sanitizeBattlePassContent(obj: any, aboutBody: string, disclaimer: string): any {
  if (typeof obj === "string") {
    if (
      obj.includes("LEGO") ||
      obj.includes("Festival") ||
      obj.includes("Jam Tracks") ||
      obj.includes("pair of Kicks") ||
      obj.includes("over 50 rewards")
    ) {
      return aboutBody;
    }
    if (obj.includes("Battle Pass: Remix") || obj.includes("December 1")) {
      return disclaimer;
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeBattlePassContent(item, aboutBody, disclaimer));
  }
  if (obj !== null && typeof obj === "object") {
    const copy: any = {};
    for (const key of Object.keys(obj)) {
      copy[key] = sanitizeBattlePassContent(obj[key], aboutBody, disclaimer);
    }
    return copy;
  }
  return obj;
}

export default function (app: Hono) {
  app.get("/content/api/pages/fortnite-game", async (c) => {
    const version = getVersion(c);
    let content: any;
    try {
      const game: any = await axios.get(
        "https://fortnitecontent-website-prod07.ol.epicgames.com/content/api/pages/fortnite-game",
        { timeout: 3500 }
      );
      content = game.data;
    } catch {
      content = {
        _title: "Fortnite Game",
        _activeDate: "2020-01-01T00:00:00.000Z",
        lastModified: new Date().toISOString(),
        _locale: "en-US",
        playlistinformation: {
          _title: "playlistinformation",
          frontend_matchmaking_header_style: "None",
          frontend_matchmaking_header_text: "",
          playlist_info: {
            _type: "Playlist Information",
            playlists: [],
          },
        },
      };
    }

    content = Object.assign(
      {},
      content,
      {
        emergencynotice: {
          news: {
            platform_messages: [],
            _type: "Battle Royale News",
            messages: [
              {
                hidden: false,
                _type: "CommonUI Simple Message Base",
                subgame: "br",
                body: "Vyne is a private server emulator designed to host older versions or the latest version of Fortnite. Enjoy this OG experience to the fullest!",
                title: "Vyne",
                spotlight: false,
              },
            ],
          },
          "jcr:isCheckedOut": true,
          _title: "emergencynotice",
          _noIndex: false,
          alwaysShow: true,
          "jcr:baseVersion":
            "a7ca237317f1e761d4ee60-7c40-45a8-aa3e-bb0a2ffa9bb5",
          _activeDate: "2018-08-06T19:00:26.217Z",
          lastModified: "2020-10-30T04:50:59.198Z",
          _locale: "en-US",
        },
      },
      {
        emergencynoticev2: {
          "jcr:isCheckedOut": true,
          _title: "emergencynoticev2",
          _noIndex: false,
          emergencynotices: {
            _type: "Emergency Notices",
            emergencynotices: [
              {
                hidden: false,
                _type: "CommonUI Emergency Notice Base",
                title: "Vyne",
                body: "Vyne is a private server emulator designed to host older versions or the latest version of Fortnite. Enjoy this “OG” experience to the fullest!",
              },
            ],
          },
          _activeDate: "2018-08-06T19:00:26.217Z",
          lastModified: "2021-03-17T15:07:27.924Z",
          _locale: "en-US",
        },
        battleroyalenewsv2: {
          news: {
            motds: [
              {
                entryType: "Website",
                image:
                  "https://media.discordapp.net/attachments/1241535588394471545/1251931646555324426/Izdelek_brez_naslova_33.png?ex=66705fb4&is=666f0e34&hm=730eb730ea6523eabe6ec8956c9d1fcb06719189f0dbf76358c1f9c55b366143&=&format=webp&quality=lossless&width=1200&height=389",
                tileImage:
                  "https://media.discordapp.net/attachments/1241535588394471545/1251931646555324426/Izdelek_brez_naslova_33.png?ex=66705fb4&is=666f0e34&hm=730eb730ea6523eabe6ec8956c9d1fcb06719189f0dbf76358c1f9c55b366143&=&format=webp&quality=lossless&width=1200&height=389",
                videoMute: false,
                hidden: false,
                tabTitleOverride: "Vyne",
                _type: "CommonUI Simple Message MOTD",
                title: "Vyne",
                body: "Vyne is a private server emulator designed to host older versions or the latest version of Fortnite. Enjoy this “OG” experience to the fullest!",
                videoLoop: false,
                videoStreamingEnabled: false,
                sortingPriority: 0,
                id: "VyneNewsBR",
                videoAutoplay: false,
                videoFullscreen: false,
                spotlight: false,
                websiteURL: "http://discord.gg/soon",
                websiteButtonText: "Join our discord",
              },
            ],
          },
          "jcr:isCheckedOut": true,
          _title: "battleroyalenewsv2",
          header: "",
          style: "None",
          _noIndex: false,
          alwaysShow: false,
          "jcr:baseVersion":
            "a7ca237317f1e704b1a186-6846-4eaa-a542-c2c8ca7e7f29",
          _activeDate: "2020-01-21T14:00:00.000Z",
          lastModified: "2021-02-10T23:57:48.837Z",
          _locale: "en-US",
        },
      }
    );

    if (version.build == 7.4) {
      const playlist = content.playlistinformation.playlist_info.playlists;

      for (let i = 0; i < playlist.length; i++) {
        if (
          playlist[i].image ===
          "https://cdn2.unrealengine.com/Fortnite/fortnite-game/playlistinformation/v12/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg" &&
          playlist[i].playlist_name === "Playlist_Music_High" &&
          playlist[i].description ===
          "Drop into Sweaty Sands for the ride of your life. (Photosensitivity Warning)" &&
          playlist[i].display_name === "Travis Scott’s Astronomical"
        ) {
          playlist[i].image = "https://i.imgur.com/3xoXe4R.png";
          playlist[i].description =
            "Fan-made Fortnite Live Event. Not endorsed by Epic Games. Drop into the water planet and enjoy the show.\nEvent Made by bigboitaj2005tajypoo(@jalzod), sizzyleaks & Era Dev Team(@ProjectEraFN)";
          playlist[i].display_name = "ERA FESTIVAL";
        }
      }
    }

    if (version.build == 8.51) {
      const playlist = content.playlistinformation.playlist_info.playlists;

      for (let i = 0; i < playlist.length; i++) {
        if (
          playlist[i].image ===
          "https://cdn2.unrealengine.com/Fortnite/fortnite-game/playlistinformation/v12/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg" &&
          playlist[i].playlist_name === "Playlist_Music_High" &&
          playlist[i].description ===
          "Drop into Sweaty Sands for the ride of your life. (Photosensitivity Warning)" &&
          playlist[i].display_name === "Travis Scott’s Astronomical"
        ) {
          playlist[i].image =
            "https://static.wikia.nocookie.net/fortnite/images/1/1b/Breakthrough_%28Full%29_-_Loading_Screen_-_Fortnite.png/revision/latest/scale-to-width-down/1000?cb=20211112181350";
          playlist[i].description = "The choice is yours!";
          playlist[i].display_name = "The Unvaulting";
        }
      }
    }

    if (version.build == 9.4 || version.build == 9.41) {
      const playlist = content.playlistinformation.playlist_info.playlists;

      for (let i = 0; i < playlist.length; i++) {
        if (
          playlist[i].image ===
          "https://cdn2.unrealengine.com/Fortnite/fortnite-game/playlistinformation/v12/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg" &&
          playlist[i].playlist_name === "Playlist_Music_High" &&
          playlist[i].description ===
          "Drop into Sweaty Sands for the ride of your life. (Photosensitivity Warning)" &&
          playlist[i].display_name === "Travis Scott’s Astronomical"
        ) {
          playlist[i].image =
            "https://i.kinja-img.com/image/upload/c_fit,q_60,w_1315/c0wwjgqh8weurqve8zkb.jpg0";
          playlist[i].description =
            "Initiate Island Defense Protocol. Emergency hyperfuel jetpacks have been granted. Take to the skies and find cover on sky platforms.";
          playlist[i].display_name = "The Final Showdown";
        }
      }
    }

    const season = version.season;
    let lobbyStage = `season${season}`;
    let lobbyBgImage = "";
    let vaultStage = `season${season}`;
    let vaultBgImage = "";

    if (season === 10) {
      lobbyStage = "seasonx";
      vaultStage = "seasonx";
    } else if (season === 11) {
      if (version.build === 11.31 || version.build === 11.4) {
        lobbyStage = "Winter19";
        vaultStage = "Winter19";
      } else {
        lobbyStage = "season11";
        vaultStage = "season11";
      }
    } else if (season === 12) {
      lobbyStage = "season12";
      vaultStage = "season12";
    } else if (season === 13) {
      lobbyStage = "season13";
      vaultStage = "season13";
    } else if (season === 14) {
      lobbyStage = "season14";
      vaultStage = "season14";
    } else if (season === 15) {
      if (version.build === 15.1) {
        lobbyStage = "season15xmas";
        vaultStage = "XmasStore2020";
      } else {
        lobbyStage = "season15";
        vaultStage = "season15";
      }
    } else if (season === 16) {
      lobbyStage = "season16";
      vaultStage = "season16";
    } else if (season === 17) {
      lobbyStage = "season17";
      vaultStage = "season17";
    } else if (season === 18) {
      lobbyStage = "season18";
      vaultStage = "season18";
    } else if (season === 19) {
      if (version.build === 19.01 || version.build === 19.0) {
        lobbyStage = "winter2021";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/t-bp19-lobby-xmas-2048x1024-f85d2684b4af.png";
        vaultStage = "season19";
        vaultBgImage = "";
      } else {
        lobbyStage = "season19";
        vaultStage = "season19";
      }
    } else if (season === 20) {
      lobbyStage = "season20";
      vaultStage = "season20";
      if (version.build === 20.4) {
        lobbyBgImage =
          "https://cdn2.unrealengine.com/t-bp20-40-armadillo-glowup-lobby-2048x2048-2048x2048-3b83b887cc7f.jpg";
      } else {
        lobbyBgImage =
          "https://cdn2.unrealengine.com/s20-landscapev4-2048x1024-2494a103ae6c.png";
      }
    } else if (season === 21) {
      if (version.build === 21.3) {
        lobbyStage = "season2130";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/nss-lobbybackground-2048x1024-f74a14565061.jpg";
      } else {
        lobbyStage = "season2100";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/s21-lobby-background-2048x1024-2e7112b25dc3.jpg";
      }
      vaultStage = "season2100";
    } else if (season === 22) {
      lobbyStage = "season22";
      lobbyBgImage =
        "https://cdn2.unrealengine.com/t-bp22-lobby-square-2048x2048-2048x2048-e4e90c6e8018.jpg";
      vaultStage = "season22";
    } else if (season === 23) {
      if (version.build === 23.1 || version.build === 23.10) {
        lobbyStage = "defaultnotris";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/t-bp23-winterfest-lobby-square-2048x2048-2048x2048-277a476e5ca6.png";
      } else {
        lobbyStage = "defaultnotris";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/t-bp23-lobby-2048x1024-2048x1024-26f2c1b27f63.png";
      }
      vaultStage = "season23";
    } else if (season === 24) {
      lobbyStage = "defaultnotris";
      lobbyBgImage =
        "https://static.wikia.nocookie.net/fortnite/images/e/e7/Chapter_4_Season_2_-_Lobby_Background_-_Fortnite.png";
      vaultStage = "season24";
    } else if (season === 25) {
      lobbyStage = "defaultnotris";
      lobbyBgImage =
        "https://static.wikia.nocookie.net/fortnite/images/c/ca/Chapter_4_Season_3_-_Lobby_Background_-_Fortnite.png";
      vaultStage = "season25";
    } else if (season === 26) {
      if (version.build === 26.3) {
        lobbyStage = "season2630";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/s26-lobby-timemachine-final-2560x1440-a3ce0018e3fa.jpg";
      } else {
        lobbyStage = "season2600";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/0814-ch4s4-lobby-2048x1024-2048x1024-e3c2cf8d342d.png";
      }
      vaultStage = "season2600";
    } else if (season === 27) {
      if (version.build === 27.11) {
        lobbyStage = "defaultnotris";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/durianlobby2-4096x2048-242a51b6a8ee.jpg";
      } else {
        lobbyStage = "season2700";
      }
      vaultStage = "season2700";
    } else if (season === 28) {
      if (version.build === 28.2) {
        lobbyStage = "defaultnotris";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/s28-tmnt-lobby-4096x2048-e6c06a310c05.jpg";
      } else {
        lobbyStage = "defaultnotris";
        lobbyBgImage =
          "https://cdn2.unrealengine.com/ch5s1-lobbybg-3640x2048-0974e0c3333c.jpg";
      }
      vaultStage = "season28";
    } else if (season === 29) {
      lobbyStage = "defaultnotris";
      if (version.build === 29.2) {
        lobbyBgImage =
          "https://cdn2.unrealengine.com/iceberg-lobby-3840x2160-217bb6ea8af9.jpg";
      } else if (version.build === 29.4) {
        lobbyBgImage =
          "https://cdn2.unrealengine.com/mkart-2940-sw-fnbr-lobby-3840x2160-4f1f1486a54a.jpg";
      } else {
        lobbyBgImage =
          "https://cdn2.unrealengine.com/br-lobby-ch5s2-4096x2304-a0879ccdaafc.jpg";
      }
      vaultStage = "season29";
    } else if (season === 31) {
      lobbyStage = "season3100";
      lobbyBgImage =
        "https://cdn2.unrealengine.com/ch5s4-lobbybg-final-2136x1202-e5885322faf1.jpg";
      vaultStage = "season3100";
    } else if (season === 33 || version.build === 33.11 || version.build === 33.1) {
      lobbyStage = "winterfest33";
      vaultStage = "season33";
    }

    content.dynamicbackgrounds = {
      _title: "dynamicbackgrounds",
      _noIndex: false,
      _activeDate: "2020-01-01T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      backgrounds: {
        _type: "DynamicBackgroundList",
        backgrounds: [
          {
            stage: lobbyStage,
            _type: "DynamicBackground",
            key: "lobby",
            backgroundimage: lobbyBgImage,
          },
          {
            stage: vaultStage,
            _type: "DynamicBackground",
            key: "vault",
            backgroundimage: vaultBgImage,
          },
        ],
      },
    };

    // Authentic Battle Pass descriptions and titles for every season
    const bpAboutTitle = "BATTLE PASS";
    const bpAboutHeading =
      season >= 11
        ? `CHAPTER ${Math.floor((season - 11) / 8) + 2} - SEASON ${((season - 11) % 8) + 1}`
        : `SEASON ${season}`;
    const bpAboutBody =
      "Level up your Battle Pass to unlock 100 tiers of rewards, including exclusive Outfits, Emotes, Pickaxes, Gliders, Wraps, and up to 1,500 V-Bucks back!";
    const bpDisclaimer =
      "Purchases of the Battle Pass are not eligible for returns through Fortnite Cancel Purchase or Return Tickets. Max level to purchase 10-level pack is 100. Unspent Battle Stars will automatically be exchanged for unclaimed Battle Pass rewards at the end of the season.";

    content.battlepassaboutmessages = {
      _title: "battlepassaboutmessages",
      _activeDate: "2020-01-01T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      news: {
        _type: "Battle Royale News",
        messages: [
          {
            _type: "CommonUI Simple Message Base",
            title: bpAboutTitle,
            body: bpAboutBody,
            image: "",
            hidden: false,
            spotlight: false,
            entryType: "Website",
          },
        ],
      },
    };

    content.seasonpass = {
      _title: "seasonpass",
      _activeDate: "2020-01-01T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      about: {
        _type: "BattlePassAboutMessage",
        title: bpAboutTitle,
        heading: bpAboutHeading,
        body: bpAboutBody,
        disclaimer: bpDisclaimer,
      },
      bGiftBattlePassEnabled: true,
      bSpecialOfferEnabled: true,
    };

    content.specialoffervideo = { bSpecialOfferEnabled: "true" };

    content.gifting = {
      _title: "gifting",
      _noIndex: false,
      _activeDate: "2018-11-27T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      bGiftBattlePassEnabled: true,
      bSpecialOfferEnabled: true,
      bEnableGifting: true,
    };

    content.seasonpasses = {
      _title: "seasonpasses",
      _noIndex: false,
      _activeDate: "2020-01-01T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      _templateName: "blank",
      battlepassdata: {
        _title: "battlepassdata",
        _activeDate: "2020-01-01T00:00:00.000Z",
        lastModified: new Date().toISOString(),
        _locale: "en-US",
        _templateName: "BattlePassPurchaseTemplate",
        bGiftBattlePassEnabled: true,
        bSpecialOfferEnabled: true,
        about: {
          title: bpAboutTitle,
          heading: bpAboutHeading,
          body: bpAboutBody,
          disclaimer: bpDisclaimer,
        },
      },
    };

    // Sanitize any remaining scraped strings (e.g. LEGO, Festival, Kicks, Remix)
    content = sanitizeBattlePassContent(content, bpAboutBody, bpDisclaimer);

    return c.json(content);
  });

  app.get("/content/api/pages/fortnite-game/seasonpasses", async (c) => {
    const version = getVersion(c);
    const season = version.season;
    const bpAboutHeading =
      season >= 11
        ? `CHAPTER ${Math.floor((season - 11) / 8) + 2} - SEASON ${((season - 11) % 8) + 1}`
        : `SEASON ${season}`;
    return c.json({
      _title: "seasonpasses",
      _noIndex: false,
      _activeDate: "2020-01-01T00:00:00.000Z",
      lastModified: new Date().toISOString(),
      _locale: "en-US",
      _templateName: "blank",
      battlepassdata: {
        _title: "battlepassdata",
        _activeDate: "2020-01-01T00:00:00.000Z",
        lastModified: new Date().toISOString(),
        _locale: "en-US",
        _templateName: "BattlePassPurchaseTemplate",
        bGiftBattlePassEnabled: true,
        bSpecialOfferEnabled: true,
        about: {
          title: "BATTLE PASS",
          heading: bpAboutHeading,
          body: "Level up your Battle Pass to unlock 100 tiers of rewards, including exclusive Outfits, Emotes, Pickaxes, Gliders, Wraps, and up to 1,500 V-Bucks back!",
          disclaimer:
            "Purchases of the Battle Pass are not eligible for returns through Fortnite Cancel Purchase or Return Tickets. Max level to purchase 10-level pack is 100. Unspent Battle Stars will automatically be exchanged for unclaimed Battle Pass rewards at the end of the season.",
        },
      },
    });
  });
  // credits to neonite / hybridfnbr
  app.post("/api/v1/fortnite-br/surfaces/*/target", async (c) => {
    return c.json({
      contentType: "collection",
      contentId: "fortnite-br-br-motd-collection",
      tcId: "8784961a-44e7-4fd5-82a6-8ef11e8c211d",
      contentMeta:
        '{"c93adbc7a8a9f94a916de62aa443e2d6":["93eff180-1465-496e-9be4-c02ef810ad82"]}',
      contentItems: [
        {
          contentType: "content-item",
          contentId: "93eff180-1465-496e-9be4-c02ef810ad82",
          tcId: "5085a6fa-108c-4f0c-abdd-3259c6406890",
          contentFields: {
            Buttons: [
              {
                Action: {
                  _type: "MotdDiscoveryAction",
                  category: "set_br_playlists",
                  islandCode: "set_br_playlists",
                  shouldOpen: true,
                },
                Style: "0",
                Text: "Play Now",
                _type: "Button",
              },
            ],
            FullScreenBackground: {
              Image: [
                {
                  width: 1920,
                  height: 1080,
                  url: "https://cdn1.epicgames.com/offer/fn/Blade_2560x1440_2560x1440-95718a8046a942675a0bc4d27560e2bb",
                },
                {
                  width: 960,
                  height: 540,
                  url: "https://cdn1.epicgames.com/offer/fn/Blade_2560x1440_2560x1440-95718a8046a942675a0bc4d27560e2bb",
                },
              ],
              _type: "FullScreenBackground",
            },
            FullScreenBody: "Made by andr1ww\nDiscord: https://discord.gg/idk",
            FullScreenTitle: "Vyne",
            TeaserBackground: {
              Image: [
                {
                  width: 1024,
                  height: 512,
                  url: "https://cdn1.epicgames.com/offer/fn/Blade_2560x1440_2560x1440-95718a8046a942675a0bc4d27560e2bb",
                },
              ],
              _type: "TeaserBackground",
            },
            TeaserTitle: "Vyne",
            VerticalTextLayout: false,
          },
          contentSchemaName: "DynamicMotd",
          contentHash: "c93adbc7a8a9f94a916de62aa443e2d6",
        },
      ],
    });
  });
}
