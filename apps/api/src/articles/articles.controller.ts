import { Controller, Get, Param, Query } from "@nestjs/common";
import { ArticlesService } from "./articles.service";

/** Public read endpoints used by the website. Takes an optional ?site= (defaults to "methstreams"). */
@Controller("articles")
export class ArticlesController {
  constructor(private readonly articles: ArticlesService) {}

  @Get()
  list(@Query("site") site?: string) {
    return this.articles.listPublished(site);
  }

  @Get(":slug")
  get(@Param("slug") slug: string, @Query("site") site?: string) {
    return this.articles.getPublishedBySlug(slug, site);
  }
}
