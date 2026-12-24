import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { BoxingService } from "./boxing.service";

/** Manual re-run of the boxing schedule sync, so it can be tested without waiting for the cron. */
@Controller("admin/boxing")
@UseGuards(SessionGuard)
export class AdminBoxingController {
  constructor(private readonly boxing: BoxingService) {}

  @Post("sync")
  async sync() {
    await this.boxing.sync();
    return { ok: true };
  }
}
