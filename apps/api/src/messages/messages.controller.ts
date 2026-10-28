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
import { MessagesService } from './messages.service.js';
import {
  ListContactsQueryDto,
  ListConversationsQueryDto,
  ListMessagesQueryDto,
  MessageModerationQueryDto,
  SendMessageDto,
  SetMessageVisibilityDto,
  UpsertBlockedWordDto,
} from './dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('messages')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MessagesController {
  constructor(private messages: MessagesService) {}

  /** Admin school-wide moderation feed - register before parametric routes. */
  @Get('moderation')
  @Roles(Role.ADMIN)
  moderation(
    @Query() query: MessageModerationQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.moderationList(query, user);
  }

  @Get('moderation/blocked-words')
  @Roles(Role.ADMIN)
  blockedWords(@CurrentUser() user: AuthUser) {
    return this.messages.blockedWordsCatalog(user);
  }

  @Post('moderation/blocked-words')
  @Roles(Role.ADMIN)
  addBlockedWord(
    @Body() dto: UpsertBlockedWordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.addBlockedWord(user, dto.lang, dto.word);
  }

  @Delete('moderation/blocked-words')
  @Roles(Role.ADMIN)
  removeBlockedWord(
    @Query('lang') lang: string,
    @Query('word') word: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.removeBlockedWord(user, lang, word);
  }

  /** Eligible recipients for the current user (paginated). */
  @Get('contacts')
  @Roles(Role.STUDENT, Role.TEACHER)
  contacts(
    @Query() query: ListContactsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.contacts(user, {
      limit: query.limit,
      offset: query.offset,
      q: query.q,
    });
  }

  /** Conversation threads for the current user. */
  @Get('conversations')
  @Roles(Role.STUDENT, Role.TEACHER)
  conversations(
    @Query() query: ListConversationsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.listConversations(user, {
      limit: query.limit,
      offset: query.offset,
      q: query.q,
    });
  }

  /** Messages in a thread (marks peer messages as read on first page). */
  @Get('conversations/:id/messages')
  @Roles(Role.STUDENT, Role.TEACHER)
  threadMessages(
    @Param('id') id: string,
    @Query() query: ListMessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.listMessages(id, user, {
      limit: query.limit,
      before: query.before,
    });
  }

  /** Send a message; creates the 1:1 thread if needed. */
  @Post()
  @Roles(Role.STUDENT, Role.TEACHER)
  send(@Body() dto: SendMessageDto, @CurrentUser() user: AuthUser) {
    return this.messages.send(dto, user);
  }

  @Patch(':id/visibility')
  @Roles(Role.ADMIN)
  setVisibility(
    @Param('id') id: string,
    @Body() dto: SetMessageVisibilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.setVisibility(id, dto.hidden, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.messages.remove(id, user);
  }
}
