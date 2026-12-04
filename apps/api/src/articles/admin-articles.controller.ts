import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { SessionGuard } from "../auth/session.guard";
import { ArticlesService } from "./articles.service";
import { AiSettingsService } from "./ai-settings.service";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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

  @Post("upload-image")
  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES } }))
  uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException(`"file" is required`);
    return this.articles.saveUploadedImage(file);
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
