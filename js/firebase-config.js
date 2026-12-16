// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCFQi2yHe7SllH9GqlFYTAdAfI-o9LImqA",
  authDomain: "ms-club-af0c3.firebaseapp.com",
  projectId: "ms-club-af0c3",
  storageBucket: "ms-club-af0c3.firebasestorage.app",
  messagingSenderId: "482479242357",
  appId: "1:482479242357:web:f0e3763b4029eaf87a4c3c",
  measurementId: "G-6LZ2W803H3"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
