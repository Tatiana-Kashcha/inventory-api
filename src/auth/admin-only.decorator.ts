import { SetMetadata } from '@nestjs/common';

export const IS_ADMIN_ONLY = 'auth:isAdminOnly';

// Restricts a route to the Admin role. Without it any signed-in Staff member
// may call the route. A Storekeeper gets `403 forbidden` (see AuthGuard).
export const AdminOnly = () => SetMetadata(IS_ADMIN_ONLY, true);
