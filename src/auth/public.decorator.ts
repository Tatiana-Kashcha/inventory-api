import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'auth:isPublic';

// Marks a route that needs no signed-in Staff member. Every other route
// requires one (see AuthGuard).
export const Public = () => SetMetadata(IS_PUBLIC, true);
