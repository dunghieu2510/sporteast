import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { NbaStandingsService } from "./nba-standings.service";

/** Manual re-run of the NBA Power Rankings auto-sync; it also runs every 10 minutes and once at startup. */
@Controller("admin/nba-standings")
@UseGuards(SessionGuard)
export class AdminNbaStandingsController {
  constructor(private readonly nbaStandings: NbaStandingsService) {}

  @Post("sync")
  async sync() {
    await this.nbaStandings.sync();
    return { ok: true };
  }
}
