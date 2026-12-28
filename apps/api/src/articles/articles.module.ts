import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { IndexNowModule } from "../indexnow/indexnow.module";
import { ArticlesController } from "./articles.controller";
import { AdminArticlesController } from "./admin-articles.controller";
import { UploadsController } from "./uploads.controller";
import { ArticlesService } from "./articles.service";
import { ArticleGeneratorService } from "./article-generator.service";
import { AiSettingsService } from "./ai-settings.service";

@Module({
  imports: [PrismaModule, AuthModule, IndexNowModule],
  controllers: [ArticlesController, AdminArticlesController, UploadsController],
  providers: [ArticlesService, ArticleGeneratorService, AiSettingsService],
})
export class ArticlesModule {}
