import { Controller, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { EspnMmaService } from "./espn-mma.service";

/** Manual re-run of the UFC/MMA sync, so it can be tested without waiting for the cron. */
@Controller("admin/espn-mma")
@UseGuards(SessionGuard)
export class AdminEspnMmaController {
  constructor(private readonly espnMma: EspnMmaService) {}

  @Post("sync")
  async sync() {
    await this.espnMma.sync();
    return { ok: true };
  }
}
