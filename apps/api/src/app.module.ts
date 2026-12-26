import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { HealthModule } from "./health/health.module";
import { LeaguesModule } from "./leagues/leagues.module";
import { MatchesModule } from "./matches/matches.module";
import { TeamsModule } from "./teams/teams.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { EspnModule } from "./espn/espn.module";
import { ContentModule } from "./content/content.module";
import { AuthModule } from "./auth/auth.module";
import { DiscordModule } from "./discord/discord.module";
import { Trend48Module } from "./trend48/trend48.module";
import { IframelyModule } from "./iframely/iframely.module";
import { ArticlesModule } from "./articles/articles.module";
import { EspnMmaModule } from "./espn-mma/espn-mma.module";
import { FlyembedModule } from "./flyembed/flyembed.module";
import { StreamcenterModule } from "./streamcenter/streamcenter.module";
import { TopstreamerModule } from "./topstreamer/topstreamer.module";
import { BacklinksModule } from "./backlinks/backlinks.module";
import { NbaStandingsModule } from "./nba-standings/nba-standings.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] }),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    HealthModule,
    LeaguesModule,
    MatchesModule,
    TeamsModule,
    RealtimeModule,
    EspnModule,
    ContentModule,
    AuthModule,
    DiscordModule,
    Trend48Module,
    IframelyModule,
    ArticlesModule,
    EspnMmaModule,
    FlyembedModule,
    StreamcenterModule,
    TopstreamerModule,
    BacklinksModule,
    NbaStandingsModule,
  ],
})
export class AppModule {}
