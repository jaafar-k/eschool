import { ArrayMinSize, IsArray, IsString } from 'class-validator';

export class BulkIdsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  ids!: string[];
}
