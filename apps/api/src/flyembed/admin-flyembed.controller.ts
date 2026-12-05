import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { FlyembedService } from "./flyembed.service";

/** Manual re-run of the flyembed.sbs embed sync, so it can be tested without waiting for the cron. */
@Controller("admin/flyembed")
@UseGuards(SessionGuard)
export class AdminFlyembedController {
  constructor(private readonly flyembed: FlyembedService) {}

  @Post("sync")
  async sync() {
    await this.flyembed.sync();
    return { ok: true };
  }
}
