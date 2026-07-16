package com.fincontrol.servlet;

import com.fincontrol.dao.*;
import com.fincontrol.model.*;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonDeserializer;
import com.google.gson.JsonSerializer;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * Servlet para API de Contas a Pagar
 */
@WebServlet("/api/accounts-payable/*")
public class AccountPayableServlet extends HttpServlet {
    
    private AccountPayableDAO accountPayableDAO = new AccountPayableDAO();
    private Gson gson;
    
    @Override
    public void init() throws ServletException {
        gson = createGson();
    }
    
    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo == null || pathInfo.equals("/")) {
                String status = request.getParameter("status");
                String startDate = request.getParameter("startDate");
                String endDate = request.getParameter("endDate");
                
                LocalDate start = startDate != null ? LocalDate.parse(startDate) : null;
                LocalDate end = endDate != null ? LocalDate.parse(endDate) : null;
                
                List<AccountPayable> accounts = accountPayableDAO.findByFilter(start, end, status);
                writeJson(response, accounts);
                
            } else if (pathInfo.equals("/pending")) {
                List<AccountPayable> accounts = accountPayableDAO.findPending();
                writeJson(response, accounts);
                
            } else if (pathInfo.equals("/overdue")) {
                List<AccountPayable> accounts = accountPayableDAO.findOverdue();
                writeJson(response, accounts);
                
            } else {
                String id = pathInfo.substring(1);
                AccountPayable account = accountPayableDAO.findById(id);
                
                if (account != null) {
                    writeJson(response, account);
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    writeJson(response, Map.of("error", "Conta não encontrada"));
                }
            }
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        String pathInfo = request.getPathInfo();
        
        try {
            String json = readBody(request);
            
            if (pathInfo != null && pathInfo.contains("/pay/")) {
                // Marcar como pago
                String id = pathInfo.replace("/pay/", "");
                Map<String, Object> data = gson.fromJson(json, Map.class);
                LocalDate paidDate = LocalDate.parse((String) data.get("paidDate"));
                java.math.BigDecimal paidAmount = new java.math.BigDecimal(data.get("paidAmount").toString());
                
                accountPayableDAO.markAsPaid(id, paidDate, paidAmount);
                writeJson(response, Map.of("success", true));
                
            } else {
                AccountPayable account = gson.fromJson(json, AccountPayable.class);
                accountPayableDAO.save(account);
                
                response.setStatus(HttpServletResponse.SC_CREATED);
                writeJson(response, account);
            }
            
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doPut(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        try {
            String json = readBody(request);
            AccountPayable account = gson.fromJson(json, AccountPayable.class);
            accountPayableDAO.update(account);
            
            writeJson(response, account);
            
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doDelete(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo != null && pathInfo.length() > 1) {
                String id = pathInfo.substring(1);
                accountPayableDAO.delete(id);
                writeJson(response, Map.of("success", true));
            } else {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                writeJson(response, Map.of("error", "ID não informado"));
            }
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doOptions(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        setCorsHeaders(response);
        response.setStatus(HttpServletResponse.SC_OK);
    }
    
    private void setCorsHeaders(HttpServletResponse response) {
        response.setHeader("Access-Control-Allow-Origin", "*");
        response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    
    private String readBody(HttpServletRequest request) throws IOException {
        StringBuilder sb = new StringBuilder();
        BufferedReader reader = request.getReader();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line);
        }
        return sb.toString();
    }
    
    private void writeJson(HttpServletResponse response, Object obj) throws IOException {
        PrintWriter out = response.getWriter();
        out.print(gson.toJson(obj));
        out.flush();
    }
    
    private Gson createGson() {
        return new GsonBuilder()
            .registerTypeAdapter(LocalDate.class, (JsonSerializer<LocalDate>) 
                (src, typeOfSrc, context) -> context.serialize(src.toString()))
            .registerTypeAdapter(LocalDate.class, (JsonDeserializer<LocalDate>) 
                (json, typeOfT, context) -> LocalDate.parse(json.getAsString()))
            .registerTypeAdapter(LocalDateTime.class, (JsonSerializer<LocalDateTime>) 
                (src, typeOfSrc, context) -> context.serialize(src.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
            .registerTypeAdapter(LocalDateTime.class, (JsonDeserializer<LocalDateTime>) 
                (json, typeOfT, context) -> LocalDateTime.parse(json.getAsString(), DateTimeFormatter.ISO_LOCAL_DATE_TIME))
            .create();
    }
}
