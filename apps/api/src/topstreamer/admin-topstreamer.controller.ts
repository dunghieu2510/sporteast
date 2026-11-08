import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { TopstreamerService } from "./topstreamer.service";

/** Manual re-run of the topstreamer.site embed sync, so it can be tested without waiting for the cron. */
@Controller("admin/topstreamer")
@UseGuards(SessionGuard)
export class AdminTopstreamerController {
  constructor(private readonly topstreamer: TopstreamerService) {}

  @Post("sync")
  async sync() {
    await this.topstreamer.sync();
    return { ok: true };
  }
}
