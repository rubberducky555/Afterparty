import { Route, Routes } from "react-router-dom";
import DevPage from "./pages/dev/DevPage";
import GroupPage from "./pages/group/GroupPage";
import HomePage from "./pages/home/HomePage";
import JoinPage from "./pages/invite/JoinPage";
import LoginPage from "./pages/login/LoginPage";
import PlannerPage from "./pages/planner/PlannerPage";
import ProfilePage from "./pages/profile/ProfilePage";
import SharePage from "./pages/share/SharePage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/" element={<HomePage />} />
      <Route path="/plan" element={<PlannerPage />} />
      <Route path="/g/:groupId" element={<GroupPage />} />
      <Route path="/s/:token" element={<SharePage />} />
      <Route path="/join/:inviteToken" element={<JoinPage />} />
      <Route path="/dev" element={<DevPage />} />
      <Route path="*" element={<p className="p-4">Not found</p>} />
    </Routes>
  );
}
