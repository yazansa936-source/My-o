// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBqhSYqtHZgQyTPas1MuN7IUC9TzdHPAkc",
  authDomain: "data-1cd53.firebaseapp.com",
  projectId: "data-1cd53",
  storageBucket: "data-1cd53.firebasestorage.app",
  messagingSenderId: "349894211057",
  appId: "1:349894211057:web:ed2d7ae769bb019f548050",
  measurementId: "G-0P465VVCTC"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
