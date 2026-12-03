import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../auth/session.guard";
import { ArticlesService } from "./articles.service";
import { AiSettingsService } from "./ai-settings.service";

type Payload = Record<string, unknown>;

@Controller("admin/articles")
@UseGuards(SessionGuard)
export class AdminArticlesController {
  constructor(
    private readonly articles: ArticlesService,
    private readonly aiSettings: AiSettingsService,
  ) {}

  @Get()
  list(@Query("site") site?: string) {
    return this.articles.listAll(site);
  }

  @Get("ai-settings")
  getAiSettings() {
    return this.aiSettings.get();
  }

  @Put("ai-settings")
  updateAiSettings(@Body() body: Payload) {
    return this.aiSettings.update(body);
  }

  @Post("suggest-topics")
  suggestTopics(@Query("site") site?: string) {
    return this.articles.suggestTopics(site);
  }

  @Post("generate")
  generate(@Body() body: { topic?: string }, @Query("site") site?: string) {
    return this.articles.generate(body?.topic ?? "", site);
  }

  @Post("create")
  create(@Body() body: { title?: string }, @Query("site") site?: string) {
    return this.articles.createManual(body?.title ?? "", site);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.articles.getById(id);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() body: Payload) {
    return this.articles.update(id, body ?? {});
  }

  @Post(":id/publish")
  publish(@Param("id") id: string, @Body() body: { sites?: string[] }) {
    return this.articles.publish(id, body?.sites ?? []);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.articles.remove(id);
  }
}
