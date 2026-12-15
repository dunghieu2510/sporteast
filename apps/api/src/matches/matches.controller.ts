import { BadRequestException, Controller, Get, Param, Query } from "@nestjs/common";
import { MatchStatus } from "@arena/db";
import { MatchesService } from "./matches.service";

@Controller("matches")
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}

  @Get()
  list(
    @Query("status") status?: string,
    @Query("league") league?: string,
    @Query("limit") limit?: string,
    @Query("date") date?: string,
  ) {
    const statuses = status
      ?.split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (statuses?.some((s) => !(s in MatchStatus))) {
      throw new BadRequestException(`status must be one of: ${Object.keys(MatchStatus).join(", ")}`);
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException(`"date" must be YYYY-MM-DD`);
    const take = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return this.matches.list({
      status: statuses as MatchStatus[] | undefined,
      league: league?.toLowerCase(),
      limit: take,
      date,
    });
  }

  /** Where an old match slug now points, after retention cleanup removed it. */
  @Get(":slug/redirect")
  redirect(@Param("slug") slug: string) {
    return this.matches.getRedirect(slug);
  }

  @Get(":slug")
  findOne(@Param("slug") slug: string) {
    return this.matches.findBySlug(slug);
  }
}
