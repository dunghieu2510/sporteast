import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AdminNbaStandingsController } from "./admin-nba-standings.controller";
import { NbaStandingsService } from "./nba-standings.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminNbaStandingsController],
  providers: [NbaStandingsService],
})
export class NbaStandingsModule {}
