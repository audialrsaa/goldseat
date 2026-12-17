// app/user/layout.jsx
import UserNavbar from "../../components/user/UserNavbar";
import UserFooter from "../../components/user/UserFooter";

export default function UserLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA]">
      <UserNavbar />
      <div className="mx-auto w-full flex-1">{children}</div>
      <UserFooter />
    </div>
  );
}