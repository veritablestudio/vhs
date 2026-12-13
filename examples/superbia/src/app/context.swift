// Who is asking, in which world: context.ts in Swift. Written by hand; VHS
// checks its fields match context.ts on every build.
struct User: Codable, Equatable, Sendable {
  let id: String
  let name: String
  let email: String
  let role: UserRole
}

enum UserRole: String, Codable, Equatable, Sendable {
  case admin
  case member
}

struct Context: Codable, Equatable, Sendable {
  let user: User?
}

// Before anyone logs in, and whenever they log out.
let guest = Context(user: nil)

// The role checks, the same as context.ts's.
func isGuest(context: Context) -> Bool {
  context.user == nil
}

func isAdmin(context: Context) -> Bool {
  context.user?.role == .admin
}

func isSelf(context: Context, userId: String) -> Bool {
  context.user?.id == userId
}
