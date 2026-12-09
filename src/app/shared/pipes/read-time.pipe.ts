import { Pipe, PipeTransform } from '@angular/core';

/** 8 → "8 min read" */
@Pipe({ name: 'readTime' })
export class ReadTimePipe implements PipeTransform {
  transform(minutes: number): string {
    return `${minutes} min read`;
  }
}
