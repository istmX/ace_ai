import { NextResponse } from 'next/server'
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

const isDashboardRoute = createRouteMatcher(['/dashboard(.*)', '/resume(.*)'])
const isApiRoute = createRouteMatcher(['/api(.*)', '/trpc(.*)'])
const isSsoCallbackRoute = createRouteMatcher(['/sso-callback(.*)'])

export default clerkMiddleware(async (auth, request) => {
  const { userId } = await auth()

  // Signed-in users can only access the dashboard (plus API & SSO callback).
  // Block /, /login, /signup, /sign-in, /forgot-password, /sale, etc.
  if (userId) {
    if (isDashboardRoute(request) || isApiRoute(request) || isSsoCallbackRoute(request)) {
      return NextResponse.next()
    }
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Signed-out users cannot access dashboard pages.
  if (isDashboardRoute(request)) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for Clerk's auto-proxy path
    '/__clerk/:path*',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
