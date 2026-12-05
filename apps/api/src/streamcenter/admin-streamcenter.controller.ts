import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { StreamcenterService } from "./streamcenter.service";

/** Manual re-run of the streamcenter.st embed sync, so it can be tested without waiting for the cron. */
@Controller("admin/streamcenter")
@UseGuards(SessionGuard)
export class AdminStreamcenterController {
  constructor(private readonly streamcenter: StreamcenterService) {}

  @Post("sync")
  async sync() {
    await this.streamcenter.sync();
    return { ok: true };
  }
}
