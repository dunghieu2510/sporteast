import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { IframelyService } from "./iframely.service";

/** Manual re-run of the iframely.lol embed sync, so it can be tested without waiting for the cron. */
@Controller("admin/iframely")
@UseGuards(SessionGuard)
export class AdminIframelyController {
  constructor(private readonly iframely: IframelyService) {}

  @Post("sync")
  async sync() {
    await this.iframely.sync();
    return { ok: true };
  }
}
