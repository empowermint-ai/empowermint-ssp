import { createServerClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROFILE_OK_COOKIE = 'ssp_profile_ok';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    // A deleted (or never fully registered) account can still carry a
    // technically valid, not-yet-expired session token. A missing profile
    // row is proof the account no longer exists, so clear the stale session
    // rather than letting a dead login route someone into a blank onboarding
    // flow instead of the real homepage.
    //
    // The profile lookup is a database round trip, so once an account has been
    // confirmed it is remembered for five minutes in a small cookie instead of
    // being repeated on every single request.
    if (request.cookies.get(PROFILE_OK_COOKIE)?.value !== user.id) {
      const { data: profile } = await supabase
        .from('users')
        .select('id')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile) {
        await supabase.auth.signOut();
        response.cookies.delete(PROFILE_OK_COOKIE);
      } else {
        response.cookies.set(PROFILE_OK_COOKIE, user.id, {
          maxAge: 300,
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
        });
      }
    }
  } else if (request.cookies.get(PROFILE_OK_COOKIE)) {
    response.cookies.delete(PROFILE_OK_COOKIE);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|offline.html).*)',
  ],
};
