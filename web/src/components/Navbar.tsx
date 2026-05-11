"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";

export default function Navbar() {
  const { data: session } = useSession();

  return (
    <nav className="bg-gray-900 text-white px-6 py-3 flex items-center justify-between">
      <Link href="/" className="text-xl font-bold tracking-tight">
        HGOJ
      </Link>

      <div className="flex items-center gap-4 text-sm">
        {session?.user ? (
          <>
            <Link href="/dashboard" className="hover:text-blue-300">
              내 현황
            </Link>
            {(session.user.role === "TEACHER" || session.user.role === "ADMIN") && (
              <Link href="/teacher" className="hover:text-blue-300">
                교사 관리
              </Link>
            )}
            <span className="text-gray-400">{session.user.email}</span>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="bg-gray-700 hover:bg-gray-600 px-3 py-1 rounded"
            >
              로그아웃
            </button>
          </>
        ) : (
          <Link href="/login" className="bg-blue-600 hover:bg-blue-500 px-4 py-1.5 rounded">
            로그인
          </Link>
        )}
      </div>
    </nav>
  );
}
