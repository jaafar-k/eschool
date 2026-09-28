import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { MessagesService } from './messages.service';
import { SendMessageDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('messages')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.STUDENT, Role.TEACHER)
export class MessagesController {
  constructor(private messages: MessagesService) {}

  /** Eligible recipients for the current user. */
  @Get('contacts')
  contacts(@CurrentUser() user: AuthUser) {
    return this.messages.contacts(user);
  }

  /** Conversation threads for the current user. */
  @Get('conversations')
  conversations(@CurrentUser() user: AuthUser) {
    return this.messages.listConversations(user);
  }

  /** Messages in a thread (marks peer messages as read). */
  @Get('conversations/:id/messages')
  threadMessages(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.listMessages(id, user);
  }

  /** Send a message; creates the 1:1 thread if needed. */
  @Post()
  send(@Body() dto: SendMessageDto, @CurrentUser() user: AuthUser) {
    return this.messages.send(dto, user);
  }
}
