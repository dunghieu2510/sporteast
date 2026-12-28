import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { IndexNowModule } from "../indexnow/indexnow.module";
import { AdminNbaStandingsController } from "./admin-nba-standings.controller";
import { NbaStandingsService } from "./nba-standings.service";

@Module({
  imports: [PrismaModule, AuthModule, IndexNowModule],
  controllers: [AdminNbaStandingsController],
  providers: [NbaStandingsService],
})
export class NbaStandingsModule {}
