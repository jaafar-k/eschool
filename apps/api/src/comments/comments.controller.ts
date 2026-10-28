import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { CommentsService } from './comments.service.js';
import {
  CreateCommentDto,
  ListCommentsDto,
  ModerationQueryDto,
  SetCommentVisibilityDto,
  UpdateCommentDto,
  UpsertBlockedWordDto,
} from './dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('comments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CommentsController {
  constructor(private comments: CommentsService) {}

  /** Admin school-wide moderation feed - register before parametric routes. */
  @Get('moderation')
  @Roles(Role.ADMIN)
  moderation(
    @Query() query: ModerationQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.moderationList(query, user);
  }

  @Get('moderation/blocked-words')
  @Roles(Role.ADMIN)
  blockedWords(@CurrentUser() user: AuthUser) {
    return this.comments.blockedWordsCatalog(user);
  }

  @Post('moderation/blocked-words')
  @Roles(Role.ADMIN)
  addBlockedWord(
    @Body() dto: UpsertBlockedWordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.addBlockedWord(user, dto.lang, dto.word);
  }

  @Delete('moderation/blocked-words')
  @Roles(Role.ADMIN)
  removeBlockedWord(
    @Query('lang') lang: string,
    @Query('word') word: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.removeBlockedWord(user, lang, word);
  }

  @Get()
  list(@Query() query: ListCommentsDto, @CurrentUser() user: AuthUser) {
    return this.comments.list(query.targetType, query.targetId, user, {
      limit: query.limit,
      offset: query.offset,
    });
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.PARENT)
  create(@Body() dto: CreateCommentDto, @CurrentUser() user: AuthUser) {
    return this.comments.create(dto, user);
  }

  @Patch(':id/visibility')
  @Roles(Role.ADMIN)
  setVisibility(
    @Param('id') id: string,
    @Body() dto: SetCommentVisibilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.setVisibility(id, dto.hidden, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.PARENT)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.PARENT)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.comments.remove(id, user);
  }
}
